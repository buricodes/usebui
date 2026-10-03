import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'

import { listen, sendMessage } from '@/messaging'
import type { GestureCandidatePayload } from '@/hooks/useGestureCapture'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut, VOICE_SHORTCUT_WORDS } from '@/hooks/shortcuts'
import { createStepExecutor } from '@/execution/executeStep'
import type { ActionHandlers } from '@/execution/executeStep'
import { runJevContinuationLoop } from '@/execution/jevContinuationLoop'
import type { JevLoopEnding, JevLoopParams } from '@/execution/jevTypes'
import { MAX_ITERATIONS } from '@/execution/stepTypes'
import { pageLoadedInteraction } from '@/session/lastInteraction'
import type { LastInteraction } from '@/session/lastInteraction'
import { buildCheckpoint } from '@/session/taskState'
import { clearTaskState, loadTaskState, saveTaskState } from '@/services/tasks/taskClient'
import { waitForSettle } from '@/verification/waitForSettle'
import { traceJev } from '@/services/trace/traceClient'
import { jevLive } from '@/execution/jevLive'
import { describeTaskForMemory, toTaskOutcome } from '@/execution/jevOutcome'
import { runAnnotation } from '@/annotation/runAnnotation'
import type { PenTrace } from '@/annotation/renderAnnotations'
import { hasSession } from '@/services/auth/authClient'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { mergeConversationMemory, recordTaskOutcome } from '@/session/conversationMemory'
import type { ConversationExchange } from '@/session/conversationMemory'
import { loadPendingReply, savePendingReply } from '@/services/pendingReply/pendingReplyClient'
import { isPendingReplyExpired } from '@/session/pendingReply'
import {
  addAgentJob,
  fetchJobResult,
  loadAgentJobs,
  removeAgentJob,
} from '@/services/agentJobs/agentJobClient'
import type { AgentJob, AgentName, PendingJobStatus } from '@/session/agentJob'
import type { VoiceErrorReason, VoiceRecordingEvent, VoiceState } from '@/services/voice'
import { useDiscovery } from '@/hooks/useDiscovery'
import { narrateJevCrash, narrateJevEnding, narrateJevRescue, narrateJevStep } from '@/narration'
import type { NarratedMessage } from '@/narration'
import { createSpeechQueue, fadeOutAudio, unlockAudioContext } from '@/services/tts'
import type { SpeechItem, SpeechQueue } from '@/services/tts'
import { abortActiveTurn, BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE } from '@/services/turn'
import type { TurnEventMessage, TurnMessageRequest } from '@/services/turn'
import type { WorkspaceBlock } from '@/ai/tambo/workspaceBlock'
import { parseTurnAction } from '@/ai/actionSchema'
import { getBrowserContext } from '@/browser/context'
import {
  AWAITING_SPEECH_TIMEOUT_MS,
  MAX_ANNOTATE_MEMORY_CHARS,
  TASK_MEMORY_WAIT_MS,
} from '@/const/voice'
import {
  cancelJourneyRecording,
  describeRecordedTurn,
  finishJourneyRecording,
  startJourneyRecording,
} from '@/observation/journeyRecorder'
import type { RecordedTurn } from '@/observation/journeyRecorder'
import { arrayBufferToBase64, base64ToArrayBuffer } from '@/lib/audioEncoding'
import {
  errorFromCaught,
  isBackendError,
  isVoiceOutage,
  makeBackendError,
  parseBackendError,
} from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { setUnspokenText, showErrorNotice } from '@/lib/errorNotice'
import { wait } from '@/lib/timing'

type DoingRun = Pick<
  JevLoopParams,
  'taskId' | 'values' | 'finalAction' | 'mode' | 'lastInteraction' | 'startIteration' | 'rescued'
> & {
  goal: string
  userWords: string
  memoryReady?: Promise<void>
}

const RESUME_WINDOW_MS = 20_000

const RESCUE_ENDINGS = new Set<JevLoopEnding>(['stuck', 'repeated-stuck', 'capped', 'no-action'])

type PendingSpeech = {
  replyText: string
  unsaid: { id: string; text: string }[]
  finished: boolean
}
type PendingReplyToSend = { unspokenText: string; pageTitle: string }

type BuiConversationHandlers = ActionHandlers & {
  onReadRelatedStatus: (target: string) => Promise<string | undefined>
  onTraceCursor?: PenTrace
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  gestureCandidatesRef: RefObject<GestureCandidatePayload[]>
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onReadRelatedStatus,
  onTraceCursor,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onSpeakingChange,
  onAudioErrorChange,
  gestureCandidatesRef,
}: BuiConversationHandlers) {
  const [isAwaitingSpeech, setIsAwaitingSpeechState] = useState(false)
  const [activeJobs, setActiveJobs] = useState<AgentJob[]>([])
  const [isUnauthenticated, setIsUnauthenticated] = useState(false)
  const [workspaceBlocks, setWorkspaceBlocks] = useState<WorkspaceBlock[]>([])
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false)
  const pendingBlocksRef = useRef<Map<string, WorkspaceBlock>>(new Map())
  const speechQueueRef = useRef<SpeechQueue | null>(null)
  if (!speechQueueRef.current) speechQueueRef.current = createSpeechQueue()
  const pendingSpeechRef = useRef<PendingSpeech | null>(null)
  const voiceFinishRef = useRef<((error?: { reason: VoiceErrorReason }) => void) | null>(null)
  const resolvedJobIdsRef = useRef<Set<number>>(new Set())
  const contextWatcherStoppedRef = useRef(true)
  const jevLoopControllerRef = useRef<AbortController | null>(null)
  const activeTurnIdRef = useRef<string | null>(null)
  const annotationControllerRef = useRef<AbortController | null>(null)

  function dismissWorkspace() {
    setWorkspaceBlocks([])
    setIsWorkspaceOpen(false)
    pendingBlocksRef.current.clear()
  }

  function claimJobResolution(jobId: number): boolean {
    if (resolvedJobIdsRef.current.has(jobId)) return false
    resolvedJobIdsRef.current.add(jobId)
    return true
  }

  function setIsAwaitingSpeech(next: boolean) {
    setIsAwaitingSpeechState(next)
    onAwaitingSpeechChange?.(next)
  }

  function setAudioError(next: boolean) {
    onAudioErrorChange?.(next)
  }

  function handleAudioError() {
    setAudioError(true)
    setIsAwaitingSpeech(false)
    onSpeakingChange?.(false)
  }

  function stopAllAudio() {
    speechQueueRef.current?.interrupt()
  }

  function speakViaQueue(text: string, onStart?: () => void, onEnd?: () => void) {
    enqueueSpeech({ id: crypto.randomUUID(), text, onStart, onEnd })
  }

  function enqueueSpeech(item: SpeechItem) {
    speechQueueRef.current?.enqueue({
      ...item,
      onError: (error) => {
        item.onError?.(error)
        if (isBackendError(error)) showErrorNotice(error, item.text || undefined)
        handleAudioError()
      },
    })
  }

  const { discovery, startDiscovery } = useDiscovery({
    announce: (line) => applyNarration({ speech: line }),
  })

  const executeStep = createStepExecutor({
    onPointToElement,
    onScrollToElement,
    onClickElement,
    onFillElement,
  })

  function speakAndClearOnFinish(text: string) {
    speakViaQueue(text, undefined, () => {
      setIsAwaitingSpeech(false)
    })
  }

  function applyNarration(narrated: NarratedMessage | null) {
    if (!narrated) return
    if (narrated.speech) speakAndClearOnFinish(narrated.speech)
  }

  function recordBackgroundTask(agentName: AgentName, jobId: number, taskType: string) {
    const job: AgentJob = { agentName, jobId, taskType, createdAt: Date.now() }
    setActiveJobs((jobs) => [...jobs, job])
    addAgentJob(job)
  }

  function describeVoiceError(reason: VoiceErrorReason): string | null {
    switch (reason) {
      case 'permission-denied':
        return `Mic permission isn't granted on this site, so I can't hear you. If it keeps happening, allow the mic in the address bar and press ${VOICE_SHORTCUT_WORDS} to try again.`
      case 'needs-grant':
        return "I need your okay to use the microphone. I've opened a page for it, allow the mic there and try again."
      case 'no-speech':
        return "I didn't catch that. Try again?"
      case 'unavailable':
        return "I couldn't find a microphone."
      case 'aborted':
        return null
      default:
        return 'Something went wrong trying to listen.'
    }
  }

  function beginTurn() {
    onThinkingChange?.(true)
    setIsAwaitingSpeech(true)
    setAudioError(false)
    stopAllAudio()
  }

  async function runDoingLoop(run: DoingRun, signal: AbortSignal) {
    try {
      await runDoingLoopUnsafe(run, signal)
    } catch {
      onThinkingChange?.(false)
      applyNarration(narrateJevCrash())
    }
  }

  async function runDoingLoopUnsafe(run: DoingRun, signal: AbortSignal) {
    const { goal, memoryReady, ...loopFields } = run
    const outcome = await runJevContinuationLoop({
      ...loopFields,
      userRequest: goal,
      executeStep,
      onStep: (step) => applyNarration(narrateJevStep(step)),
      onCheckpoint: (task) => void saveTaskState(task),
      readRelatedStatus: onReadRelatedStatus,
      signal,
    })
    void clearTaskState()
    if (outcome.detail?.error) showErrorNotice(outcome.detail.error)

    const rescue =
      !signal.aborted && !run.rescued && run.mode !== 'demo' && RESCUE_ENDINGS.has(outcome.ending)
    const ending = rescue ? narrateJevRescue() : narrateJevEnding(outcome)
    applyNarration(ending)
    traceJev(run.taskId, 'bui said', ending?.speech ?? '(nothing)')
    jevLive.spoken(run.taskId, ending?.speech ?? '')

    const task = toTaskOutcome(outcome, ending?.speech ?? '')
    if (memoryReady) await Promise.race([memoryReady, wait(TASK_MEMORY_WAIT_MS)])
    const latest = await loadConversationMemory()
    await saveConversationMemory(
      recordTaskOutcome(
        latest,
        run.userWords,
        describeTaskForMemory(task),
        outcome.ending === 'aborted' ? undefined : task,
      ),
    )

    if (rescue) rescueWithDiscovery(run, outcome.lastInteraction, signal)
  }

  function rescueWithDiscovery(
    run: DoingRun,
    lastInteraction: LastInteraction | undefined,
    signal: AbortSignal,
  ) {
    traceJev(run.taskId, 'rescue', `Starting Deep Discovery for: ${run.goal}`)
    startDiscovery(run.goal, [], (update) => {
      traceJev(
        run.taskId,
        'rescue result',
        `status: ${update.status}${update.result ? `, page: ${update.result.title} (${update.result.url})` : ''}`,
      )
      if (signal.aborted || jevLoopControllerRef.current?.signal !== signal) return
      const found = update.status === 'found' ? update.result : undefined
      if (!found || found.recordAt !== undefined) return
      const next: DoingRun = { ...run, lastInteraction, startIteration: 0, rescued: true }
      if (new URL(found.url, location.href).href === location.href) {
        void runDoingLoop(next, signal)
        return
      }
      const checkpoint = buildCheckpoint({
        taskId: run.taskId,
        userRequest: run.goal,
        lastInteraction,
        iterationCount: 0,
        hostname: new URL(found.url, location.href).hostname,
        userWords: run.userWords,
        values: run.values,
        finalAction: run.finalAction,
        mode: run.mode,
        rescued: true,
      })
      void saveTaskState(checkpoint).then(() => location.assign(found.url))
    })
  }

  async function sendTurnRequest(
    source: { kind: 'voice'; recording: VoiceRecordingEvent } | { kind: 'proactive' },
    pendingReplyToSend: PendingReplyToSend | null,
    pendingJobOverride?: { jobId: number; agentName: AgentName },
  ) {
    const turnId = crypto.randomUUID()
    activeTurnIdRef.current = turnId
    beginTurn()
    let stopListening = () => {}

    const memory = await loadConversationMemory()
    const lastTask = memory?.lastTask
    if (memory && lastTask) void saveConversationMemory({ ...memory, lastTask: undefined })
    let markTurnMemorySaved: () => void = () => {}
    const turnMemorySaved = new Promise<void>((resolve) => {
      markTurnMemorySaved = resolve
    })
    const jobIdToCheck = pendingJobOverride?.jobId ?? activeJobs[0]?.jobId

    pendingSpeechRef.current = { replyText: '', unsaid: [], finished: false }
    pendingBlocksRef.current.clear()

    let sentenceText = ''
    let turnAudioEnqueued = 0
    let turnAudioEnded = 0
    let turnStreamDone = false
    let voiceFailed = false

    function onTurnAudioStart() {
      setIsAwaitingSpeech(false)
      onSpeakingChange?.(true)
    }

    function onTurnAudioEnd() {
      turnAudioEnded += 1
      if (turnStreamDone && turnAudioEnded >= turnAudioEnqueued) onSpeakingChange?.(false)
    }

    function appendSpokenText(text: string) {
      sentenceText = sentenceText ? `${sentenceText} ${text}` : text
      if (pendingSpeechRef.current) pendingSpeechRef.current.replyText = sentenceText
      if (voiceFailed) setUnspokenText(sentenceText)
    }

    function noteUnsaid(id: string, text: string) {
      pendingSpeechRef.current?.unsaid.push({ id, text })
    }

    function markSaid(id: string) {
      const pending = pendingSpeechRef.current
      if (pending) pending.unsaid = pending.unsaid.filter((sentence) => sentence.id !== id)
    }

    function enqueueTurnAudio(id: string, text: string, b64: string) {
      turnAudioEnqueued += 1
      speechQueueRef.current?.enqueue({
        id,
        text,
        audio: base64ToArrayBuffer(b64),
        onStart: onTurnAudioStart,
        onEnd: () => {
          markSaid(id)
          onTurnAudioEnd()
        },
      })
    }

    function finish(error?: { reason: VoiceErrorReason }) {
      if (error && pendingSpeechRef.current) pendingSpeechRef.current.finished = true
      stopListening()
      if (error) {
        stopAllAudio()
        onSpeakingChange?.(false)
      } else {
        turnStreamDone = true
        if (turnAudioEnded >= turnAudioEnqueued) onSpeakingChange?.(false)
      }
      voiceFinishRef.current?.(error)
      onThinkingChange?.(false)
      setIsAwaitingSpeech(false)
    }

    function failTurn(error: BackendError) {
      showErrorNotice(error)
      if (!isVoiceOutage(error)) speakAndClearOnFinish(error.message)
    }

    function handleAction(data: unknown) {
      const resolved = parseTurnAction(data)
      if (!resolved || resolved.type === 'reply') return

      if (resolved.type === 'background_task') {
        recordBackgroundTask(resolved.agentName, resolved.jobId, resolved.taskType)
        return
      }

      if (resolved.type === 'annotate') {
        annotationControllerRef.current?.abort()
        const controller = new AbortController()
        annotationControllerRef.current = controller
        runAnnotation({
          question: resolved.goal,
          enqueueSpeech,
          onDone: (narration) => {
            const user = transcriptText
            const page = turnPageTitle
            if (!user || narration.length === 0) return
            void turnMemorySaved.then(async () => {
              const latest = await loadConversationMemory()
              const bui = narration.join(' ').slice(0, MAX_ANNOTATE_MEMORY_CHARS)
              await saveConversationMemory(
                mergeConversationMemory(latest, undefined, withActivity({ user, bui, page })),
              )
            })
          },
          onTrace: onTraceCursor,
          signal: controller.signal,
        })
        return
      }

      if (pendingSpeechRef.current) pendingSpeechRef.current.replyText = resolved.text
      if (!sentenceText) applyNarration({ speech: resolved.text })

      if (resolved.type === 'discover') {
        startDiscovery(resolved.goal, resolved.synonyms)
        return
      }

      if (activeTurnIdRef.current !== turnId) return
      jevLoopControllerRef.current?.abort()
      const controller = new AbortController()
      jevLoopControllerRef.current = controller
      void runDoingLoop(
        {
          taskId: turnId,
          goal: resolved.goal,
          userWords: transcriptText,
          values: resolved.values,
          finalAction: resolved.finalAction,
          mode: resolved.mode,
          memoryReady: turnMemorySaved,
        },
        controller.signal,
      )
    }

    let transcriptText = ''
    let turnPageTitle = ''
    let turnActivity: string[] = []

    function withActivity(exchange: ConversationExchange): ConversationExchange {
      return turnActivity.length > 0 ? { ...exchange, did: turnActivity } : exchange
    }

    function handleMessage(message: TurnEventMessage) {
      if (message.turnId !== turnId) return
      if (activeTurnIdRef.current !== turnId) {
        stopListening()
        return
      }

      switch (message.event) {
        case 'transcript.final': {
          const { text } = message.data as { text: string }
          transcriptText = text
          break
        }
        case 'action':
          handleAction(message.data)
          break
        case 'reply.sentence': {
          const { index, text } = message.data as { index: number; text: string }
          appendSpokenText(text)
          noteUnsaid(`${turnId}-sentence-${index}`, text)
          break
        }
        case 'audio.chunk': {
          const chunk = message.data as {
            sentenceIndex: number
            seq: number
            mime: string
            b64: string
          }
          enqueueTurnAudio(`${turnId}-sentence-${chunk.sentenceIndex}`, '', chunk.b64)
          break
        }
        case 'acknowledgment': {
          const { text, b64 } = message.data as { text: string; mime: string; b64: string }
          appendSpokenText(text)
          enqueueTurnAudio(`${turnId}-ack`, text, b64)
          break
        }
        case 'ui.block': {
          const raw = message.data as
            | { id: string; kind: 'component'; component: string; data: unknown; caption?: string }
            | { id: string; kind: 'text'; text: string }
          const block: WorkspaceBlock =
            raw.kind === 'text'
              ? { kind: 'text', id: raw.id, text: raw.text }
              : {
                  kind: 'component',
                  id: raw.id,
                  instruction: {
                    id: raw.id,
                    component: raw.component,
                    data: raw.data,
                    caption: raw.caption,
                  },
                }
          pendingBlocksRef.current.set(raw.id, block)
          setIsWorkspaceOpen(true)
          break
        }
        case 'ui.reveal': {
          const { id } = message.data as { id: string }
          const pending = pendingBlocksRef.current.get(id)
          if (pending) {
            setWorkspaceBlocks((blocks) => [...blocks, pending])
            pendingBlocksRef.current.delete(id)
          }
          break
        }
        case 'error': {
          const error = parseBackendError(message.data)
          if (error.stage === 'tts') {
            voiceFailed = true
            showErrorNotice(error, sentenceText || undefined)
          } else {
            showErrorNotice(error)
          }
          break
        }
        case 'done': {
          const { summary, pendingJob } = message.data as {
            totalSentences: number
            summary?: string
            pendingJob?: { jobId: number; status: PendingJobStatus }
          }
          const buiReplyText = pendingSpeechRef.current?.replyText ?? ''
          const exchange =
            transcriptText && buiReplyText
              ? withActivity({ user: transcriptText, bui: buiReplyText, page: turnPageTitle })
              : null
          void loadConversationMemory()
            .then((latest) =>
              saveConversationMemory(mergeConversationMemory(latest ?? memory, summary, exchange)),
            )
            .then(markTurnMemorySaved)

          if (
            pendingJob &&
            pendingJob.status !== 'pending' &&
            pendingJob.status !== 'running' &&
            claimJobResolution(pendingJob.jobId)
          ) {
            setActiveJobs((jobs) => jobs.filter((job) => job.jobId !== pendingJob.jobId))
            removeAgentJob(pendingJob.jobId)
          }

          finish()
          break
        }
        case 'turn.failed': {
          const error = message.data as BackendError
          if (error.reason === 'unauthorized') setIsUnauthenticated(true)
          else failTurn(error)
          finish()
          break
        }
        case 'turn.cancelled':
          finish()
          break
        default:
          break
      }
    }

    stopListening = listen(BUI_TURN_EVENT_MESSAGE, (message) => {
      handleMessage(message)
      return undefined
    })

    const browserContext = getBrowserContext()
    turnPageTitle = browserContext.title
    let recorded: RecordedTurn = { pageChanges: [], journey: [] }
    if (source.kind === 'voice' && !contextWatcherStoppedRef.current) {
      contextWatcherStoppedRef.current = true
      recorded = await finishJourneyRecording()
      turnActivity = describeRecordedTurn(recorded)
    }

    const gestureCandidates = gestureCandidatesRef.current
    gestureCandidatesRef.current = []
    const baseRequest = {
      type: BUI_TURN_MESSAGE as typeof BUI_TURN_MESSAGE,
      turnId,
      context: JSON.stringify(browserContext),
      lastInteraction: lastTask ? JSON.stringify(lastTask) : undefined,
      gestureCandidates:
        gestureCandidates.length > 0 ? JSON.stringify(gestureCandidates) : undefined,
      historySummary: memory?.summary || undefined,
      recentTurns:
        memory?.recentTurns && memory.recentTurns.length > 0
          ? JSON.stringify(memory.recentTurns)
          : undefined,
      pendingReply: pendingReplyToSend ? JSON.stringify(pendingReplyToSend) : undefined,
      pageChanges:
        recorded.pageChanges.length > 0 ? JSON.stringify(recorded.pageChanges) : undefined,
      journey: recorded.journey.length > 0 ? JSON.stringify(recorded.journey) : undefined,
      pendingJobId: jobIdToCheck !== undefined ? String(jobIdToCheck) : undefined,
    }

    const request: TurnMessageRequest =
      source.kind === 'proactive'
        ? { ...baseRequest, proactive: 'true' }
        : source.recording.transcript
          ? {
              ...baseRequest,
              transcript: source.recording.transcript,
              clientSttMs: String(source.recording.sttMs ?? ''),
            }
          : {
              ...baseRequest,
              audio: arrayBufferToBase64(await source.recording.blob.arrayBuffer()),
              contentType: source.recording.contentType,
            }

    sendMessage(request).catch((error) => {
      if (activeTurnIdRef.current !== turnId) {
        stopListening()
        return
      }
      failTurn(errorFromCaught('extension', error))
      finish()
    })
  }

  async function startVoiceTurn(recording: VoiceRecordingEvent) {
    await sendTurnRequest({ kind: 'voice', recording }, null)
  }

  async function startProactiveTurn(pending: PendingReplyToSend) {
    await sendTurnRequest({ kind: 'proactive' }, pending)
  }

  async function announceFinishedJob(job: AgentJob) {
    await sendTurnRequest({ kind: 'proactive' }, null, {
      jobId: job.jobId,
      agentName: job.agentName,
    })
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
    onThinkingChange?.(false)
    let cancelled = false

    void loadTaskState().then(async (task) => {
      if (cancelled || !task || task.status !== 'active') return
      await clearTaskState()
      if (Date.now() - task.updatedAt > RESUME_WINDOW_MS) return
      if (!task.pendingAction && !task.rescued) return
      const sameSite = task.hostname === window.location.hostname
      const stepsLeft = task.iterationCount + 1 < MAX_ITERATIONS
      if ((!sameSite && !task.resumeAnyHost) || !stepsLeft) return

      const lastInteraction = task.pendingAction
        ? pageLoadedInteraction(task.userRequest, task.pendingAction)
        : task.lastInteraction

      traceJev(
        task.taskId,
        'resume',
        `New page loaded: ${document.title} (${window.location.href}). Pending action: ${JSON.stringify(task.pendingAction ?? null)}. Carrying on from step ${task.iterationCount}.`,
      )
      applyNarration({
        speech: 'Picking up where I left off.',
      })
      await waitForSettle(window.location.href)
      if (cancelled) return
      const controller = new AbortController()
      jevLoopControllerRef.current = controller
      void runDoingLoop(
        {
          taskId: task.taskId,
          goal: task.userRequest,
          userWords: task.userWords ?? '',
          values: task.values,
          finalAction: task.finalAction,
          mode: task.mode,
          lastInteraction,
          startIteration: task.iterationCount + (task.pendingAction ? 1 : 0),
          rescued: task.rescued,
        },
        controller.signal,
      )
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false

    void loadPendingReply().then((pending) => {
      if (cancelled || !pending) return
      if (isPendingReplyExpired(pending) || pending.hostname !== window.location.hostname) return

      void startProactiveTurn({
        unspokenText: pending.unspokenText,
        pageTitle: pending.pageTitle ?? '',
      })
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false

    void loadAgentJobs().then(async (jobs) => {
      if (jobs.length === 0 || cancelled) return

      const reconciled = await Promise.all(
        jobs.map(async (job) => ({ job, response: await fetchJobResult(job.jobId) })),
      )
      if (cancelled) return

      const stillActive: AgentJob[] = []
      const toAnnounce: AgentJob[] = []
      let sawUnauthorized = false

      for (const { job, response } of reconciled) {
        if (response.kind === 'not-ready') {
          stillActive.push({ ...job, stage: response.stage })
        } else if (response.kind === 'error') {
          stillActive.push(job)
        } else if (response.kind === 'unauthorized') {
          stillActive.push(job)
          sawUnauthorized = true
        } else if (
          (response.kind === 'succeeded' || response.kind === 'failed') &&
          claimJobResolution(job.jobId)
        ) {
          removeAgentJob(job.jobId)
          toAnnounce.push(job)
        } else if (response.kind === 'succeeded' || response.kind === 'failed') {
          removeAgentJob(job.jobId)
        }
      }

      setActiveJobs(stillActive)
      if (sawUnauthorized) setIsUnauthenticated(true)
      if (toAnnounce[0]) void announceFinishedJob(toAnnounce[0])
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (activeJobs.length === 0) return

    let cancelled = false

    const timer = setTimeout(() => void pollJobs(), 5000)

    async function pollJobs() {
      const results = await Promise.all(
        activeJobs.map(async (job) => ({ job, response: await fetchJobResult(job.jobId) })),
      )
      if (cancelled) return

      const toAnnounce: AgentJob[] = []

      for (const { job, response } of results) {
        if (
          (response.kind === 'succeeded' || response.kind === 'failed') &&
          claimJobResolution(job.jobId)
        ) {
          setActiveJobs((jobs) => jobs.filter((j) => j.jobId !== job.jobId))
          removeAgentJob(job.jobId)
          toAnnounce.push(job)
        } else if (response.kind === 'succeeded' || response.kind === 'failed') {
          setActiveJobs((jobs) => jobs.filter((j) => j.jobId !== job.jobId))
          removeAgentJob(job.jobId)
        } else if (response.kind === 'not-ready') {
          setActiveJobs((jobs) =>
            jobs.map((j) => (j.jobId === job.jobId ? { ...j, stage: response.stage } : j)),
          )
        } else if (response.kind === 'unauthorized') {
          setIsUnauthenticated(true)
        }
      }

      if (toAnnounce[0]) void announceFinishedJob(toAnnounce[0])
    }

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeJobs])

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
    onRecording: (recording) => {
      void startVoiceTurn(recording)
    },
    onError: (reason) => {
      const message = describeVoiceError(reason)
      if (message) {
        showErrorNotice(
          makeBackendError('microphone', {
            message,
            retryable: reason !== 'permission-denied' && reason !== 'needs-grant',
            detail: reason,
          }),
        )
        speakAndClearOnFinish(message)
      } else {
        stopAllAudio()
        setIsAwaitingSpeech(false)
        onSpeakingChange?.(false)
      }
    },
    onStateChange: (nextState) => {
      if (nextState === 'listening') {
        contextWatcherStoppedRef.current = false
        startJourneyRecording()
      } else if (
        (nextState === 'idle' || nextState === 'error') &&
        !contextWatcherStoppedRef.current
      ) {
        contextWatcherStoppedRef.current = true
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
      setIsUnauthenticated(true)
      return
    }
    setIsUnauthenticated(false)
    stopAllAudio()
    onSpeakingChange?.(false)
    pendingSpeechRef.current = null
    if (activeTurnIdRef.current !== null) {
      activeTurnIdRef.current = null
      abortActiveTurn()
      onThinkingChange?.(false)
      setIsAwaitingSpeech(false)
    }
    jevLoopControllerRef.current?.abort()
    annotationControllerRef.current?.abort()
    voice.start()
  }

  useVoiceShortcut({ onTrigger: () => void toggleVoiceInput() })

  useEffect(() => {
    if (!isAwaitingSpeech) return
    const timer = setTimeout(() => {
      stopAllAudio()
      setIsAwaitingSpeech(false)
      onSpeakingChange?.(false)
    }, AWAITING_SPEECH_TIMEOUT_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAwaitingSpeech])

  return {
    isUnauthenticated,
    workspaceBlocks,
    isWorkspaceOpen,
    dismissWorkspace,
    discovery,
  }
}
