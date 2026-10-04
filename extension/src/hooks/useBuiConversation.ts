import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { requestSignedOutNotice } from '@/services/speech/requestSpeech'
import { usePermissionPrompts } from '@/hooks/usePermissionPrompts'
import { parseTurnAction } from '@/ai/actionSchema'
import { runAnnotation } from '@/annotation/runAnnotation'
import type { PenTrace } from '@/annotation/renderAnnotations'
import { getBrowserContext } from '@/browser/context'
import { MAX_ANNOTATE_MEMORY_CHARS } from '@/const/voice'
import type { ActionHandlers } from '@/execution/stepExecutor'
import { useAgentJobs } from '@/hooks/conversation/useAgentJobs'
import { useDoingLoop } from '@/hooks/conversation/useDoingLoop'
import { useSpeechOutput } from '@/hooks/conversation/useSpeechOutput'
import { useWorkspacePanel } from '@/hooks/conversation/useWorkspacePanel'
import { buildTurnRequest } from '@/hooks/conversation/turnRequest'
import type { TurnSource } from '@/hooks/conversation/turnRequest'
import { createTurnSession } from '@/hooks/conversation/turnSession'
import type { PendingSpeech, TurnActionContext } from '@/hooks/conversation/turnSession'
import { describeVoiceError, isPermissionProblem } from '@/hooks/conversation/voiceErrors'
import { useDiscovery } from '@/hooks/useDiscovery'
import type { GestureCandidate } from '@/types/api/models.generated'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut } from '@/hooks/shortcuts'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { errorFromCaught, isVoiceOutage, makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { setUnspokenText, showErrorNotice } from '@/lib/errorNotice'
import { listen, sendMessage } from '@/messaging'
import {
  cancelJourneyRecording,
  describeRecordedTurn,
  finishJourneyRecording,
  startJourneyRecording,
} from '@/liveChanges/journeyRecorder'
import type { RecordedTurn } from '@/liveChanges/journeyRecorder'
import { hasSession } from '@/services/auth/authClient'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { loadPendingReply, savePendingReply } from '@/services/pendingReply/pendingReplyClient'
import { fadeOutAudio, unlockAudioContext } from '@/services/speech'
import { abortActiveTurn, BUI_TURN_EVENT_MESSAGE } from '@/services/turn'
import type { VoiceRecordingEvent, VoiceState, VoiceErrorReason } from '@/services/voice'
import type { AgentJob } from '@/session/agentJob'
import { mergeConversationMemory } from '@/session/conversationMemory'
import { isPendingReplyExpired } from '@/session/pendingReply'
import type { ActionEvent, PendingReply } from '@/types/api/models.generated'

const SIGNED_OUT_REPEAT_MS = 4000

type BuiConversationHandlers = {
  actions: ActionHandlers
  onReadRelatedStatus: (target: string) => Promise<string | undefined>
  onTraceCursor?: PenTrace
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  gestureCandidatesRef: RefObject<GestureCandidate[]>
}

type TurnOrigin =
  | { kind: 'voice'; recording: VoiceRecordingEvent }
  | {
      kind: 'proactive'
      pendingReply: PendingReply | null
      pendingJobId?: number
      followUp?: { question: string; userWords: string }
    }

export function useBuiConversation({
  actions,
  onReadRelatedStatus,
  onTraceCursor,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onSpeakingChange,
  onAudioErrorChange,
  gestureCandidatesRef,
}: BuiConversationHandlers) {
  const [isUnauthenticated, setIsUnauthenticated] = useState(false)
  const pendingSpeechRef = useRef<PendingSpeech | null>(null)
  const voiceFinishRef = useRef<((error?: { reason: VoiceErrorReason }) => void) | null>(null)
  const isRecordingJourneyRef = useRef(false)
  const activeTurnIdRef = useRef<string | null>(null)
  const annotationControllerRef = useRef<AbortController | null>(null)
  const resumeOfferRef = useRef<PendingReply | null>(null)
  const lastSignedOutNoticeRef = useRef(0)
  const followUpTurnIdRef = useRef<string | null>(null)

  const speech = useSpeechOutput({ onAwaitingSpeechChange, onSpeakingChange, onAudioErrorChange })
  usePermissionPrompts((line) => speech.applyNarration({ speech: line }))
  const workspace = useWorkspacePanel()
  const jobs = useAgentJobs({
    onUnauthorized: () => setIsUnauthenticated(true),
    onFinished: (job) => void announceFinishedJob(job),
  })
  const { discovery, startDiscovery } = useDiscovery({
    announce: (line) => speech.applyNarration({ speech: line }),
  })
  const doing = useDoingLoop({
    actions,
    readRelatedStatus: onReadRelatedStatus,
    applyNarration: speech.applyNarration,
    startDiscovery,
    answerAfterTask: (question, userWords) =>
      void sendTurnRequest({
        kind: 'proactive',
        pendingReply: null,
        followUp: { question, userWords },
      }),
    onThinkingChange,
  })

  function announceSignedOut() {
    setIsUnauthenticated(true)
    const notice = makeBackendError('unauthorized')
    showErrorNotice(notice)
    if (Date.now() - lastSignedOutNoticeRef.current < SIGNED_OUT_REPEAT_MS) return
    lastSignedOutNoticeRef.current = Date.now()
    void requestSignedOutNotice().then((result) => {
      if (!result.ok) return
      speech.enqueueClip({
        id: crypto.randomUUID(),
        text: notice.message,
        audio: result.data.buffer,
      })
    })
  }

  function failTurn(error: BackendError) {
    showErrorNotice(error)
    if (!isVoiceOutage(error)) speech.speakAndClearOnFinish(error.message)
  }

  function handleTurnAction(data: ActionEvent, turn: TurnActionContext) {
    const action = parseTurnAction(data)
    if (!action || action.type === 'reply') return

    if (action.type === 'background_task') {
      jobs.record(action.agentName, action.jobId, action.taskType)
      return
    }

    if (action.type === 'annotate') {
      annotationControllerRef.current?.abort()
      const controller = new AbortController()
      annotationControllerRef.current = controller
      runAnnotation({
        question: action.goal,
        enqueueSpeech: speech.enqueueSpeech,
        onDone: (narration) => {
          if (!turn.transcript || narration.length === 0) return
          void turn.memorySaved.then(async () => {
            const latest = await loadConversationMemory()
            const bui = narration.join(' ').slice(0, MAX_ANNOTATE_MEMORY_CHARS)
            const exchange = turn.withActivity({ user: turn.transcript, bui, page: turn.pageTitle })
            await saveConversationMemory(mergeConversationMemory(latest, undefined, exchange))
          })
        },
        onTrace: onTraceCursor,
        signal: controller.signal,
      })
      return
    }

    if (pendingSpeechRef.current) pendingSpeechRef.current.replyText = action.text
    if (!turn.spokenSoFar) speech.applyNarration({ speech: action.text })

    if (action.type === 'discover') {
      startDiscovery(action.goal, action.synonyms)
      return
    }

    if (activeTurnIdRef.current !== turn.turnId) return
    doing.start({
      taskId: turn.turnId,
      goal: action.goal,
      userWords: turn.transcript,
      values: action.values,
      finalAction: action.finalAction,
      mode: action.mode,
      answerAfter: turn.turnId === followUpTurnIdRef.current ? undefined : action.answerAfter,
      fromFollowUp: turn.turnId === followUpTurnIdRef.current,
      memoryReady: turn.memorySaved,
    })
  }

  async function turnSource(origin: TurnOrigin): Promise<TurnSource> {
    if (origin.kind === 'proactive') return { kind: 'proactive' }
    const { recording } = origin
    if (recording.transcript) {
      return { kind: 'transcript', transcript: recording.transcript, sttMs: recording.sttMs }
    }
    const audio = arrayBufferToBase64(await recording.blob.arrayBuffer())
    return { kind: 'audio', audio, contentType: recording.contentType }
  }

  async function recordTurnActivity(origin: TurnOrigin): Promise<RecordedTurn> {
    if (origin.kind !== 'voice' || !isRecordingJourneyRef.current) {
      return { pageChanges: [], journey: [] }
    }
    isRecordingJourneyRef.current = false
    return finishJourneyRecording()
  }

  function pendingReplyFor(origin: TurnOrigin): PendingReply | null {
    if (origin.kind === 'proactive') {
      if (origin.pendingReply) resumeOfferRef.current = origin.pendingReply
      return origin.pendingReply
    }
    const offered = resumeOfferRef.current
    resumeOfferRef.current = null
    return offered ? { ...offered, offered: true } : null
  }

  async function sendTurnRequest(origin: TurnOrigin) {
    const turnId = crypto.randomUUID()
    activeTurnIdRef.current = turnId
    const followUp = origin.kind === 'proactive' ? origin.followUp : undefined
    followUpTurnIdRef.current = followUp ? turnId : null
    onThinkingChange?.(true)
    speech.setIsAwaitingSpeech(true)
    speech.setAudioError(false)
    speech.stopAllAudio()

    const memory = await loadConversationMemory()
    if (memory?.lastTask) void saveConversationMemory({ ...memory, lastTask: undefined })
    const pendingJobId =
      origin.kind === 'proactive' && origin.pendingJobId !== undefined
        ? origin.pendingJobId
        : jobs.activeJobs[0]?.jobId

    pendingSpeechRef.current = { replyText: '', unsaid: [], finished: false }
    workspace.clearStaged()

    const session = createTurnSession({
      turnId,
      memory,
      answeringFor: followUp?.userWords,
      isActive: () => activeTurnIdRef.current === turnId,
      pendingSpeech: () => pendingSpeechRef.current,
      enqueueClip: speech.enqueueClip,
      stopAllAudio: speech.stopAllAudio,
      setAwaitingSpeech: speech.setIsAwaitingSpeech,
      setSpeaking: (speaking) => onSpeakingChange?.(speaking),
      setThinking: (thinking) => onThinkingChange?.(thinking),
      finishVoice: (error) => voiceFinishRef.current?.(error),
      stageBlock: workspace.stage,
      revealBlock: workspace.reveal,
      showError: showErrorNotice,
      setUnspokenText,
      failTurn,
      onUnauthorized: announceSignedOut,
      onAction: handleTurnAction,
      resolveJob: jobs.resolveFromTurn,
      memoryStore: { load: loadConversationMemory, save: saveConversationMemory },
    })
    session.listenWith(
      listen(BUI_TURN_EVENT_MESSAGE, (message) => {
        session.handle(message)
        return undefined
      }),
    )

    const context = getBrowserContext()
    const recorded = await recordTurnActivity(origin)
    session.recordPage(context.title, describeRecordedTurn(recorded))

    const gestureCandidates = gestureCandidatesRef.current
    gestureCandidatesRef.current = []
    const request = buildTurnRequest({
      turnId,
      source: await turnSource(origin),
      context,
      memory,
      gestureCandidates,
      pendingReply: pendingReplyFor(origin),
      recorded,
      pendingJobId,
      followUp: followUp && { question: followUp.question },
    })

    sendMessage(request).catch((error) => session.failToSend(errorFromCaught('extension', error)))
  }

  async function announceFinishedJob(job: AgentJob) {
    await sendTurnRequest({ kind: 'proactive', pendingReply: null, pendingJobId: job.jobId })
  }

  useEffect(() => {
    let cancelled = false
    void hasSession().then((ok) => {
      if (!cancelled) setIsUnauthenticated(!ok)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void loadPendingReply().then((pending) => {
      if (cancelled || !pending) return
      if (isPendingReplyExpired(pending) || pending.hostname !== window.location.hostname) return
      void sendTurnRequest({
        kind: 'proactive',
        pendingReply: { unspokenText: pending.unspokenText, pageTitle: pending.pageTitle ?? '' },
      })
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    function handlePageHide() {
      fadeOutAudio()
      const pending = pendingSpeechRef.current
      const unsaid =
        pending?.unsaid
          .map((sentence) => sentence.text)
          .join(' ')
          .trim() ?? ''
      if (!pending || pending.finished || !unsaid) return
      savePendingReply({
        unspokenText: unsaid,
        pageTitle: document.title,
        hostname: window.location.hostname,
        updatedAt: Date.now(),
      })
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [])

  const voice = useVoiceInput({
    onRecording: (recording) => void sendTurnRequest({ kind: 'voice', recording }),
    onError: (reason) => {
      const message = describeVoiceError(reason)
      if (!message) {
        speech.stopAllAudio()
        speech.setIsAwaitingSpeech(false)
        onSpeakingChange?.(false)
        return
      }
      showErrorNotice(
        makeBackendError('microphone', {
          message,
          retryable: !isPermissionProblem(reason),
          detail: reason,
        }),
      )
      speech.speakAndClearOnFinish(message)
    },
    onStateChange: (nextState) => {
      if (nextState === 'listening') {
        isRecordingJourneyRef.current = true
        startJourneyRecording()
      } else if ((nextState === 'idle' || nextState === 'error') && isRecordingJourneyRef.current) {
        isRecordingJourneyRef.current = false
        cancelJourneyRecording()
      }
      onVoiceStateChange?.(nextState)
    },
  })

  useEffect(() => {
    voiceFinishRef.current = voice.finishTurn
  }, [voice.finishTurn])

  async function toggleVoiceInput() {
    unlockAudioContext()
    if (voice.state === 'listening') {
      voice.stop()
      return
    }
    if (!(await hasSession())) {
      announceSignedOut()
      return
    }
    setIsUnauthenticated(false)
    speech.stopAllAudio()
    onSpeakingChange?.(false)
    pendingSpeechRef.current = null
    if (activeTurnIdRef.current !== null) {
      activeTurnIdRef.current = null
      abortActiveTurn()
      onThinkingChange?.(false)
      speech.setIsAwaitingSpeech(false)
    }
    doing.abort()
    annotationControllerRef.current?.abort()
    voice.start()
  }

  useVoiceShortcut({ onTrigger: () => void toggleVoiceInput() })

  return {
    isUnauthenticated,
    workspaceBlocks: workspace.blocks,
    isWorkspaceOpen: workspace.isOpen,
    dismissWorkspace: workspace.dismiss,
    discovery,
  }
}
