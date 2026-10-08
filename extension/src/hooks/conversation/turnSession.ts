import type { WorkspaceBlock } from '@/workspace/workspaceBlock'
import { parseBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import type { TurnEventMessage } from '@/services/turn/protocol'
import type { SpeechItem } from '@/services/speech'
import type { VoiceErrorReason } from '@/services/voice'
import { mergeConversationMemory, recordTaskOutcome } from '@/session/conversationMemory'
import type { ConversationMemory, ConversationTurn } from '@/session/conversationMemory'
import type { ActionEvent, PendingJobStatus, UIBlockEvent } from '@/types/api/models.generated'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'

export type PendingSpeech = {
  replyText: string
  unsaid: { id: string; text: string }[]
  finished: boolean
}

export type TurnActionContext = {
  turnId: string
  transcript: string
  spokenSoFar: string
  pageTitle: string
  memorySaved: Promise<void>
  withActivity: (exchange: ConversationTurn) => ConversationTurn
}

export type TurnSessionDeps = {
  turnId: string
  memory: ConversationMemory | null
  answeringFor?: string
  isActive: () => boolean
  pendingSpeech: () => PendingSpeech | null
  enqueueClip: (item: SpeechItem) => void
  pointAt?: (refs: string[]) => void
  stopAllAudio: () => void
  setAwaitingSpeech: (waiting: boolean) => void
  setSpeaking: (speaking: boolean) => void
  setThinking: (thinking: boolean) => void
  finishVoice: (error?: { reason: VoiceErrorReason }) => void
  stageBlock: (block: WorkspaceBlock) => void
  revealBlock: (id: string) => void
  showError: (error: BackendError, unspokenText?: string) => void
  setUnspokenText: (text: string) => void
  failTurn: (error: BackendError) => void
  onUnauthorized: () => void
  onAction: (action: ActionEvent, context: TurnActionContext) => void
  resolveJob: (pendingJob: PendingJobStatus | undefined) => void
  memoryStore: {
    load: () => Promise<ConversationMemory | null>
    save: (memory: ConversationMemory) => Promise<void>
  }
}

function toWorkspaceBlock(raw: UIBlockEvent): WorkspaceBlock {
  if (raw.kind === 'text') return { kind: 'text', id: raw.id, text: raw.text ?? '' }
  return {
    kind: 'component',
    id: raw.id,
    instruction: {
      id: raw.id,
      component: raw.component ?? '',
      data: raw.data,
      caption: raw.caption,
    },
  }
}

function markSaid(pending: PendingSpeech | null, id: string) {
  if (pending) pending.unsaid = pending.unsaid.filter((sentence) => sentence.id !== id)
}

export function createTurnSession(deps: TurnSessionDeps) {
  const { turnId } = deps
  let stopListening = () => {}
  let spokenText = ''
  let clipsQueued = 0
  let clipsEnded = 0
  let streamDone = false
  let voiceFailed = false
  let transcript = ''
  let pageTitle = ''
  let activity: string[] = []
  const pointers = new Map<string, string[]>()
  let markMemorySaved: () => void = () => {}
  const memorySaved = new Promise<void>((resolve) => {
    markMemorySaved = resolve
  })

  function withActivity(exchange: ConversationTurn): ConversationTurn {
    return activity.length > 0 ? { ...exchange, did: activity } : exchange
  }

  function appendSpokenText(text: string) {
    spokenText = spokenText ? `${spokenText} ${text}` : text
    const pending = deps.pendingSpeech()
    if (pending) pending.replyText = spokenText
    if (voiceFailed) deps.setUnspokenText(spokenText)
  }

  function enqueueTurnAudio(id: string, text: string, b64: string) {
    clipsQueued += 1
    deps.enqueueClip({
      id,
      text,
      audio: base64ToArrayBuffer(b64),
      onStart: () => {
        deps.setAwaitingSpeech(false)
        deps.setSpeaking(true)
        deps.pointAt?.(pointers.get(id) ?? [])
      },
      onEnd: () => {
        markSaid(deps.pendingSpeech(), id)
        clipsEnded += 1
        if (streamDone && clipsEnded >= clipsQueued) deps.setSpeaking(false)
      },
    })
  }

  function finish(error?: { reason: VoiceErrorReason }) {
    const pending = deps.pendingSpeech()
    if (error && pending) pending.finished = true
    stopListening()
    if (error) {
      deps.stopAllAudio()
      deps.setSpeaking(false)
    } else {
      streamDone = true
      if (clipsEnded >= clipsQueued) deps.setSpeaking(false)
    }
    deps.finishVoice(error)
    deps.setThinking(false)
    deps.setAwaitingSpeech(false)
  }

  function saveMemory(summary: string | undefined) {
    const reply = deps.pendingSpeech()?.replyText ?? ''
    const exchange =
      transcript && reply ? withActivity({ user: transcript, bui: reply, page: pageTitle }) : null
    void deps.memoryStore
      .load()
      .then((latest) => {
        const merged = mergeConversationMemory(latest ?? deps.memory, summary, exchange)
        const answered =
          deps.answeringFor && reply ? recordTaskOutcome(merged, deps.answeringFor, reply) : merged
        return deps.memoryStore.save(answered)
      })
      .then(markMemorySaved)
  }

  function handle(message: TurnEventMessage) {
    if (message.turnId !== turnId) return
    if (!deps.isActive()) {
      stopListening()
      return
    }

    switch (message.event) {
      case 'transcript.final':
        transcript = message.data.text
        break
      case 'action':
        deps.onAction(message.data, {
          turnId,
          transcript,
          spokenSoFar: spokenText,
          pageTitle,
          memorySaved,
          withActivity,
        })
        break
      case 'reply.sentence': {
        const id = `${turnId}-sentence-${message.data.index}`
        appendSpokenText(message.data.text)
        deps.pendingSpeech()?.unsaid.push({ id, text: message.data.text })
        if (message.data.refs) pointers.set(id, message.data.refs)
        break
      }
      case 'audio.chunk':
        enqueueTurnAudio(`${turnId}-sentence-${message.data.sentenceIndex}`, '', message.data.b64)
        break
      case 'acknowledgment':
        appendSpokenText(message.data.text)
        enqueueTurnAudio(`${turnId}-ack`, message.data.text, message.data.b64)
        break
      case 'ui.block':
        deps.stageBlock(toWorkspaceBlock(message.data))
        break
      case 'ui.reveal':
        deps.revealBlock(message.data.id)
        break
      case 'error': {
        const error = parseBackendError(message.data)
        if (error.stage === 'tts') {
          voiceFailed = true
          deps.showError(error, spokenText || undefined)
        } else {
          deps.showError(error)
        }
        break
      }
      case 'done':
        saveMemory(message.data.summary)
        deps.resolveJob(message.data.pendingJob)
        finish()
        break
      case 'turn.failed':
        if (message.data.reason === 'unauthorized') deps.onUnauthorized()
        else deps.failTurn(message.data)
        finish()
        break
      case 'turn.cancelled':
        finish()
        break
    }
  }

  return {
    handle,
    listenWith(stop: () => void) {
      stopListening = stop
    },
    recordPage(title: string, did: string[]) {
      pageTitle = title
      activity = did
    },
    failToSend(error: BackendError) {
      if (!deps.isActive()) {
        stopListening()
        return
      }
      deps.failTurn(error)
      finish()
    },
  }
}

export function noteActionLine(
  pending: PendingSpeech | null,
  action: { type: string; text: string },
): void {
  if (!pending) return
  pending.replyText = action.text
  pending.finished = action.type !== 'discover'
}
