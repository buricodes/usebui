import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { usePermissionPrompts } from '@/hooks/usePermissionPrompts'
import { parseTurnAction } from '@/ai/actionSchema'
import type { PenTrace } from '@/annotation/renderAnnotations'
import { getBrowserContext } from '@/browser/context'
import type { ActionHandlers } from '@/execution/stepExecutor'
import { useAgentJobs } from '@/hooks/conversation/useAgentJobs'
import { useDoingLoop } from '@/hooks/conversation/useDoingLoop'
import { useSpeechOutput } from '@/hooks/conversation/useSpeechOutput'
import { usePanel } from '@/hooks/conversation/usePanel'
import { buildTurnRequest } from '@/hooks/conversation/turnRequest'
import type { TurnSource } from '@/hooks/conversation/turnRequest'
import { createTurnSession, noteActionLine } from '@/hooks/conversation/turnSession'
import type { PendingSpeech, TurnActionContext } from '@/hooks/conversation/turnSession'
import { describeVoiceError, isPermissionProblem } from '@/hooks/conversation/voiceErrors'
import { useDiscovery } from '@/hooks/useDiscovery'
import { doingRunFor, startTurnAnnotation } from '@/hooks/conversation/turnActions'
import { startDiscoverAction, startWebLookup } from '@/hooks/conversation/lookup'
import { startResearch } from '@/hooks/conversation/research'
import { pointAtRefs } from '@/hooks/conversation/pointing'
import { usePanelShelf } from '@/hooks/conversation/usePanelShelf'
import { useMemories } from '@/hooks/conversation/useMemories'
import { announceSignedOut } from '@/hooks/conversation/signedOutNotice'
import { takeGestures } from '@/browser/gesture/pictureForGesture'
import type { Gesture } from '@/types/api/models.generated'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut } from '@/hooks/shortcuts'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { errorFromCaught, isVoiceOutage, makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { setUnspokenText, showErrorNotice } from '@/lib/errorNotice'
import { showShortcutNote } from '@/lib/shortcutNote'
import { listen, sendMessage } from '@/messaging'
import {
  cancelJourneyRecording,
  describeRecordedTurn,
  finishJourneyRecording,
  startJourneyRecording,
} from '@/liveChanges/journeyRecorder'
import type { RecordedTurn } from '@/liveChanges/journeyRecorder'
import { hasSession } from '@/services/auth/authClient'
import { withConsent } from '@/services/consent/consent'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { loadPendingReply, savePendingReply } from '@/services/pendingReply/pendingReplyClient'
import { fadeOutAudio, unlockAudioContext } from '@/services/speech'
import { abortActiveTurn, BUI_TURN_EVENT_MESSAGE } from '@/services/turn'
import type { VoiceRecordingEvent, VoiceState, VoiceErrorReason } from '@/services/voice'
import type { AgentJob } from '@/session/agentJob'
import { isPendingReplyExpired } from '@/session/pendingReply'
import type { ActionEvent, PendingReply, TaskFollowUp } from '@/types/api/models.generated'

type BuiConversationHandlers = {
  actions: ActionHandlers
  onReadRelatedStatus: (target: string) => Promise<string | undefined>
  onTraceCursor?: PenTrace
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  gesturesRef: RefObject<Gesture[]>
}

type TurnOrigin =
  | { kind: 'voice'; recording: VoiceRecordingEvent }
  | { kind: 'typed'; text: string }
  | {
      kind: 'proactive'
      pendingReply: PendingReply | null
      pendingJobId?: number
      followUp?: TaskFollowUp & { userWords: string }
    }

async function turnSource(origin: TurnOrigin): Promise<TurnSource> {
  if (origin.kind === 'proactive') return { kind: 'proactive' }
  if (origin.kind === 'typed') return { kind: 'transcript', transcript: origin.text }
  const { recording } = origin
  if (recording.transcript) {
    return { kind: 'transcript', transcript: recording.transcript, sttMs: recording.sttMs }
  }
  const audio = arrayBufferToBase64(await recording.blob.arrayBuffer())
  return { kind: 'audio', audio, contentType: recording.contentType }
}

function pendingReplyFor(
  origin: TurnOrigin,
  resumeOfferRef: { current: PendingReply | null },
): PendingReply | null {
  if (origin.kind === 'proactive') {
    if (origin.pendingReply) resumeOfferRef.current = origin.pendingReply
    return origin.pendingReply
  }
  const offered = resumeOfferRef.current
  resumeOfferRef.current = null
  return offered ? { ...offered, offered: true } : null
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
  gesturesRef,
}: BuiConversationHandlers) {
  const [isUnauthenticated, setIsUnauthenticated] = useState(false)
  const [isResearching, setIsResearching] = useState(false)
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
  const panel = usePanel(showErrorNotice)
  const memories = useMemories(panel.isOpen)
  const shelf = usePanelShelf({
    ensureOpen: panel.ensureOpen,
    showTarget: panel.showTarget,
    clickAt: actions.onClickElement,
    pointAt: actions.onPointToElement,
  })
  const jobs = useAgentJobs({
    onUnauthorized: () => setIsUnauthenticated(true),
    onFinished: (job) => void announceFinishedJob(job),
  })
  const { discovery, isLookingUp, startDiscovery, openPage, stopLookup } = useDiscovery({
    announce: (line) => speech.applyNarration({ speech: line }),
  })
  const doing = useDoingLoop({
    actions,
    readRelatedStatus: onReadRelatedStatus,
    applyNarration: speech.applyNarration,
    startDiscovery,
    answerAfterTask: askFollowUpTurn,
    onThinkingChange,
    onResearchingChange: setIsResearching,
  })

  function askFollowUpTurn(followUp: TaskFollowUp, userWords: string) {
    void sendTurnRequest({
      kind: 'proactive',
      pendingReply: null,
      followUp: { ...followUp, userWords },
    })
  }

  function onSignedOut() {
    const markSignedOut = () => setIsUnauthenticated(true)
    announceSignedOut({
      lastSpokenAt: lastSignedOutNoticeRef,
      markSignedOut,
      enqueueClip: speech.enqueueClip,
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
      const deps = { controllerRef: annotationControllerRef, enqueueSpeech: speech.enqueueSpeech }
      return startTurnAnnotation(action.goal, turn, { ...deps, onTrace: onTraceCursor })
    }

    noteActionLine(pendingSpeechRef.current, action)
    if (!turn.spokenSoFar) speech.applyNarration({ speech: action.text })

    if (action.type === 'open') return openPage(action.url)
    if (action.type === 'panel') return void panel.open(action.goal, shelf.target(action.ref))
    if (action.type === 'show_panel') return shelf.show(action.ref)
    if (action.type === 'remember' || action.type === 'forget') return memories.refresh()

    const fromFollowUp = turn.turnId === followUpTurnIdRef.current
    const isCurrent = () => activeTurnIdRef.current === turn.turnId
    const lookups = { ask: askFollowUpTurn, onBusy: setIsResearching, startDiscovery, isCurrent }
    if (action.type === 'research') return startResearch(action, turn, fromFollowUp, lookups)
    if (action.type === 'discover') return startDiscoverAction(action, turn, fromFollowUp, lookups)
    if (action.type === 'web') return startWebLookup(action.goal, turn, fromFollowUp, lookups)

    if (!isCurrent()) return
    doing.start(doingRunFor(action, turn, fromFollowUp))
  }

  async function recordTurnActivity(origin: TurnOrigin): Promise<RecordedTurn> {
    if (origin.kind !== 'voice' || !isRecordingJourneyRef.current) {
      return { pageChanges: [], journey: [] }
    }
    isRecordingJourneyRef.current = false
    return finishJourneyRecording()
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

    const session = createTurnSession({
      turnId,
      memory,
      answeringFor: followUp?.userWords,
      isActive: () => activeTurnIdRef.current === turnId,
      pendingSpeech: () => pendingSpeechRef.current,
      enqueueClip: speech.enqueueClip,
      pointAt: (refs) => void pointAtRefs(refs, onTraceCursor),
      showKeys: showShortcutNote,
      stopAllAudio: speech.stopAllAudio,
      setAwaitingSpeech: speech.setIsAwaitingSpeech,
      setSpeaking: (speaking) => onSpeakingChange?.(speaking),
      setThinking: (thinking) => onThinkingChange?.(thinking),
      finishVoice: (error) => voiceFinishRef.current?.(error),
      showError: showErrorNotice,
      setUnspokenText,
      failTurn,
      onUnauthorized: onSignedOut,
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

    const gestures = await takeGestures(gesturesRef)
    const request = buildTurnRequest({
      turnId,
      source: await turnSource(origin),
      context,
      memory,
      gestures,
      pendingReply: pendingReplyFor(origin, resumeOfferRef),
      recorded,
      pendingJobId,
      panels: await shelf.load(),
      followUp: followUp && {
        question: followUp.question,
        kind: followUp.kind,
        pages: followUp.pages,
      },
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
      onSignedOut()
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
    stopLookup()
    annotationControllerRef.current?.abort()
    voice.start()
  }

  useVoiceShortcut({ onTrigger: () => withConsent(toggleVoiceInput)() })

  return {
    isUnauthenticated,
    isResearching: isResearching || isLookingUp,
    panel,
    memories,
    askFromPanel: (text: string) => withConsent(() => sendTurnRequest({ kind: 'typed', text }))(),
    speakText: speech.speakAndClearOnFinish,
    activeAgents: jobs.activeJobs,
    discovery,
  }
}
