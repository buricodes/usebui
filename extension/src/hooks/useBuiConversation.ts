import { useEffect, useRef, useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import type { GestureCandidatePayload } from '@/hooks/useGestureCapture'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut } from '@/hooks/useVoiceShortcut'
import { createStepExecutor } from '@/execution/executeStep'
import type { ActionHandlers } from '@/execution/executeStep'
import { runExecutionLoop } from '@/execution/executionLoop'
import type { ExecutionSeed, ExecutionStep } from '@/execution/executionLoop'
import { runJevContinuationLoop } from '@/execution/jevContinuationLoop'
import { runAnnotation } from '@/annotation/runAnnotation'
import type { PenTrace } from '@/annotation/renderAnnotations'
import { hasSession } from '@/services/auth/authClient'
import { useSession } from '@/session/useSession'
import { isTaskExpired } from '@/session/taskState'
import type { TaskState } from '@/session/taskState'
import { clearTaskState, loadTaskState, saveTaskState } from '@/services/tasks/taskClient'
import { clearTeachState, loadTeachState } from '@/services/teach/teachClient'
import { isTeachExpired } from '@/session/teachState'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { mergeConversationMemory } from '@/session/conversationMemory'
import { loadPendingReply, savePendingReply } from '@/services/pendingReply/pendingReplyClient'
import { isPendingReplyExpired } from '@/session/pendingReply'
import {
  addAgentJob,
  fetchJobResult,
  loadAgentJobs,
  removeAgentJob,
} from '@/services/agentJobs/agentJobClient'
import type { AgentJob, AgentName, PendingJobStatus } from '@/session/agentJob'
import type { VoiceErrorReason, VoiceState } from '@/services/voice'
import { useDiscovery } from '@/hooks/useDiscovery'
import { useTeachMode } from '@/hooks/useTeachMode'
import type { TeachStatus } from '@/hooks/useTeachMode'
import { narrateStep } from '@/narration'
import type { NarratedMessage } from '@/narration'
import { createSpeechQueue, fadeOutAudio, unlockAudioContext } from '@/services/tts'
import type { SpeechItem, SpeechQueue } from '@/services/tts'
import { BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE } from '@/services/turn'
import type { TurnEventMessage, TurnMessageRequest } from '@/services/turn'
import type { WorkspaceBlock } from '@/ai/tambo/workspaceBlock'
import { parseTurnAction } from '@/ai/actionSchema'
import { getBrowserContext } from '@/browser/context'
import { AWAITING_SPEECH_TIMEOUT_MS, MAX_VISIBLE_MESSAGES, STT_PROVIDER } from '@/const/voice'
import {
  startContextChangeWatcher,
  stopContextChangeWatcher,
} from '@/observation/contextChangeWatcher'
import { arrayBufferToBase64, base64ToArrayBuffer } from '@/utils/audioEncoding'
import { pushDebugLogs } from '@/lib/debugLog'

type PendingSpeech = { unspokenText: string; expectedPage: string; finished: boolean }
type PendingReplyToSend = { unspokenText: string; expectedPage: string; landingMatched: boolean }

type BuiConversationHandlers = ActionHandlers & {
  onReadRelatedStatus: (target: string) => Promise<string | undefined>
  onHighlightElement: (target: string) => Promise<boolean>
  onDemonstrateClick: (target: string) => Promise<boolean>
  onTraceCursor?: PenTrace
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onSpeakingChange?: (speaking: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  onTeachStatusChange?: (status: TeachStatus) => void
  gestureCandidates: GestureCandidatePayload[]
  onGestureCandidatesUsed: () => void
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onReadRelatedStatus,
  onHighlightElement,
  onDemonstrateClick,
  onTraceCursor,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onSpeakingChange,
  onAudioErrorChange,
  onTeachStatusChange,
  gestureCandidates,
  onGestureCandidatesUsed,
}: BuiConversationHandlers) {
  const [isAwaitingSpeech, setIsAwaitingSpeechState] = useState(false)
  const [activeJobs, setActiveJobs] = useState<AgentJob[]>([])
  const [isUnauthenticated, setIsUnauthenticated] = useState(false)
  const [workspaceBlocks, setWorkspaceBlocks] = useState<WorkspaceBlock[]>([])
  const [isWorkspaceOpen, setIsWorkspaceOpen] = useState(false)
  const pendingBlocksRef = useRef<Map<string, WorkspaceBlock>>(new Map())
  const { taskState, setTaskState, clearTask } = useSession()
  const { messages, createMessage, appendMessages, updateMessageText } =
    useChatMessages(MAX_VISIBLE_MESSAGES)
  const speechQueueRef = useRef<SpeechQueue | null>(null)
  if (!speechQueueRef.current) speechQueueRef.current = createSpeechQueue()
  const pendingSpeechRef = useRef<PendingSpeech | null>(null)
  const voiceFinishRef = useRef<((error?: { reason: VoiceErrorReason }) => void) | null>(null)
  const resolvedJobIdsRef = useRef<Set<number>>(new Set())
  const contextWatcherStoppedRef = useRef(true)
  const jevLoopControllerRef = useRef<AbortController | null>(null)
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
        handleAudioError()
      },
    })
  }

  const { discovery, startDiscovery } = useDiscovery({
    announce: (line) => applyNarration({ chat: line, speech: line }),
  })

  const teachMode = useTeachMode({
    onPointToElement,
    onHighlightElement,
    onDemonstrateClick,
    speak: speakViaQueue,
    stopSpeaking: stopAllAudio,
    onNarrate: (text) => appendMessages(createMessage('ai', text)),
  })

  useEffect(() => {
    onTeachStatusChange?.(teachMode.status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachMode.status])

  useEffect(() => {
    window.__buiTeach = teachMode.start
  }, [teachMode.start])

  const executeStep = createStepExecutor({
    onPointToElement,
    onScrollToElement,
    onClickElement,
    onFillElement,
    onAutofillFields,
  })

  function speakAndClearOnFinish(text: string) {
    speakViaQueue(text, undefined, () => {
      setIsAwaitingSpeech(false)
    })
  }

  function createAiMessage(text: string) {
    speakAndClearOnFinish(text)
    return createMessage('ai', text)
  }

  function applyNarration(narrated: NarratedMessage | null) {
    if (!narrated) return
    if (narrated.chat) appendMessages(createMessage('ai', narrated.chat))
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
        return "I need microphone access — check this site's permissions and try again."
      case 'no-speech':
        return "I didn't catch that — try again."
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

  async function runLoop(userRequest: string, seed: ExecutionSeed) {
    beginTurn()

    function onStep(step: ExecutionStep) {
      applyNarration(narrateStep(step))
    }

    async function onPersist(task: TaskState) {
      setTaskState(task)
      await saveTaskState(task)
    }

    async function onTerminal() {
      clearTask()
      await clearTaskState()
    }

    await runExecutionLoop(
      userRequest,
      seed,
      executeStep,
      onStep,
      teachMode.start,
      recordBackgroundTask,
      onPersist,
      onTerminal,
      onReadRelatedStatus,
    )

    onThinkingChange?.(false)
  }

  async function sendTurnRequest(
    source: { kind: 'voice'; blob: Blob; contentType: string } | { kind: 'proactive' },
    pendingReplyToSend: PendingReplyToSend | null,
    pendingJobOverride?: { jobId: number; agentName: AgentName },
  ) {
    const turnId = crypto.randomUUID()
    beginTurn()

    const memory = await loadConversationMemory()
    const jobIdToCheck = pendingJobOverride?.jobId ?? activeJobs[0]?.jobId

    pendingSpeechRef.current = { unspokenText: '', expectedPage: '', finished: false }
    pendingBlocksRef.current.clear()

    let sentenceText = ''
    let aiMessageId: string | null = null
    let turnAudioEnqueued = 0
    let turnAudioEnded = 0
    let turnStreamDone = false

    function onTurnAudioStart() {
      setIsAwaitingSpeech(false)
      onSpeakingChange?.(true)
    }

    function onTurnAudioEnd() {
      turnAudioEnded += 1
      if (turnStreamDone && turnAudioEnded >= turnAudioEnqueued) onSpeakingChange?.(false)
    }

    function onTurnAudioError(id: string, error: unknown) {
      pushDebugLogs([
        `[turn] "${id}" degraded: ${error instanceof Error ? error.message : String(error)}`,
      ])
    }

    function appendSpokenText(text: string) {
      sentenceText = sentenceText ? `${sentenceText} ${text}` : text
      if (pendingSpeechRef.current) pendingSpeechRef.current.unspokenText = sentenceText
      if (aiMessageId === null) {
        const aiMessage = createMessage('ai', sentenceText)
        aiMessageId = aiMessage.id
        appendMessages(aiMessage)
      } else {
        updateMessageText(aiMessageId, sentenceText)
      }
    }

    function enqueueTurnAudio(id: string, text: string, b64: string) {
      turnAudioEnqueued += 1
      speechQueueRef.current?.enqueue({
        id,
        text,
        audio: base64ToArrayBuffer(b64),
        onStart: onTurnAudioStart,
        onEnd: onTurnAudioEnd,
        onError: (error) => onTurnAudioError(id, error),
      })
    }

    function finish(error?: { reason: VoiceErrorReason }) {
      if (pendingSpeechRef.current) pendingSpeechRef.current.finished = true
      chrome.runtime.onMessage.removeListener(handleMessage)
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

    function handleAction(data: unknown) {
      const resolved = parseTurnAction(data)
      if (!resolved || resolved.type === 'reply') return

      if (resolved.type === 'teach') {
        if (pendingSpeechRef.current) {
          pendingSpeechRef.current.unspokenText =
            resolved.closing || 'Started a guided walkthrough.'
        }
        teachMode.start(resolved.steps, resolved.closing)
        return
      }

      if (resolved.type === 'background_task') {
        recordBackgroundTask(resolved.agentName, resolved.jobId, resolved.taskType)
        return
      }

      if (resolved.type === 'annotate') {
        appendMessages(createMessage('ai', resolved.text))
        annotationControllerRef.current?.abort()
        const controller = new AbortController()
        annotationControllerRef.current = controller
        runAnnotation({
          question: resolved.goal,
          enqueueSpeech,
          onNarrate: (text) => appendMessages(createMessage('ai', text)),
          onTrace: onTraceCursor,
          signal: controller.signal,
        })
        return
      }

      if (pendingSpeechRef.current) pendingSpeechRef.current.unspokenText = resolved.text
      if (!sentenceText) applyNarration({ chat: resolved.text, speech: resolved.text })

      if (resolved.type === 'discover') {
        startDiscovery(resolved.goal, resolved.synonyms)
        return
      }

      jevLoopControllerRef.current?.abort()
      const controller = new AbortController()
      jevLoopControllerRef.current = controller
      runJevContinuationLoop({
        taskId: turnId,
        userRequest: resolved.goal,
        plan: [],
        lastInteraction: undefined,
        executeStep,
        onStep: (step) => applyNarration(narrateStep(step)),
        readRelatedStatus: onReadRelatedStatus,
        signal: controller.signal,
      })
    }

    let transcriptText = ''
    let turnPageTitle = ''

    function handleMessage(message: TurnEventMessage) {
      if (message?.type !== BUI_TURN_EVENT_MESSAGE || message.turnId !== turnId) return

      switch (message.event) {
        case 'transcript.final': {
          const { text } = message.data as { text: string }
          transcriptText = text
          appendMessages(createMessage('user', text))
          break
        }
        case 'action':
          handleAction(message.data)
          break
        case 'reply.sentence': {
          const { text } = message.data as { index: number; text: string }
          appendSpokenText(text)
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
          pushDebugLogs([`[turn] ui.block held: id=${raw.id} kind=${raw.kind}`])
          break
        }
        case 'ui.reveal': {
          const { id } = message.data as { id: string }
          const pending = pendingBlocksRef.current.get(id)
          if (pending) {
            setWorkspaceBlocks((blocks) => [...blocks, pending])
            pendingBlocksRef.current.delete(id)
            pushDebugLogs([`[turn] ui.reveal matched id=${id}, revealing ${pending.kind}`])
          } else {
            pushDebugLogs([`[turn] ui.reveal id=${id} did not match any held block — ignored`])
          }
          break
        }
        case 'error': {
          const { stage, message: errorMessage } = message.data as {
            stage: string
            message: string
          }
          pushDebugLogs([`[turn] ${stage} error: ${errorMessage}`])
          if (stage === 'stt') {
            appendMessages(createAiMessage("I couldn't quite make out what you said — try again."))
            finish()
          } else if (stage === 'llm') {
            appendMessages(createAiMessage('Something went wrong figuring that out — try again.'))
            finish()
          }
          break
        }
        case 'done': {
          const { summary, pendingJob } = message.data as {
            totalSentences: number
            summary?: string
            pendingJob?: { jobId: number; status: PendingJobStatus }
          }
          const buiReplyText = pendingSpeechRef.current?.unspokenText ?? ''
          const exchange =
            transcriptText && buiReplyText
              ? { user: transcriptText, bui: buiReplyText, page: turnPageTitle }
              : null
          const updated = mergeConversationMemory(memory, summary, exchange)
          saveConversationMemory(updated)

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
        case 'turn.network-error':
          appendMessages(
            createAiMessage('The connection dropped before I could finish — try again.'),
          )
          finish()
          break
        case 'turn.unauthorized':
          setIsUnauthenticated(true)
          finish()
          break
        case 'turn.malformed-request':
          appendMessages(
            createAiMessage("That request didn't go through properly on my end — try again."),
          )
          finish()
          break
        case 'turn.server-error':
          appendMessages(createAiMessage('Something went wrong on my end — try again.'))
          finish()
          break
        default:
          pushDebugLogs([
            `[turn] unrecognized event "${message.event}": ${JSON.stringify(message.data)}`,
          ])
          break
      }
    }

    chrome.runtime.onMessage.addListener(handleMessage)

    const browserContext = getBrowserContext()
    turnPageTitle = browserContext.title

    const baseRequest = {
      type: BUI_TURN_MESSAGE as typeof BUI_TURN_MESSAGE,
      turnId,
      context: JSON.stringify(browserContext),
      lastInteraction: taskState?.lastInteraction
        ? JSON.stringify(taskState.lastInteraction)
        : undefined,
      plan:
        taskState?.plan && taskState.plan.length > 0 ? JSON.stringify(taskState.plan) : undefined,
      teachContext:
        teachMode.status === 'paused'
          ? JSON.stringify({ steps: teachMode.steps, currentIndex: teachMode.currentIndex })
          : undefined,
      gestureCandidates:
        gestureCandidates.length > 0 ? JSON.stringify(gestureCandidates) : undefined,
      historySummary: memory?.summary || undefined,
      recentTurns:
        memory?.recentTurns && memory.recentTurns.length > 0
          ? JSON.stringify(memory.recentTurns)
          : undefined,
      pendingReply: pendingReplyToSend ? JSON.stringify(pendingReplyToSend) : undefined,
      pendingJobId: jobIdToCheck !== undefined ? String(jobIdToCheck) : undefined,
    }

    const request: TurnMessageRequest =
      source.kind === 'voice'
        ? {
            ...baseRequest,
            audio: arrayBufferToBase64(await source.blob.arrayBuffer()),
            contentType: source.contentType,
            sttProvider: STT_PROVIDER,
          }
        : { ...baseRequest, proactive: 'true' }

    chrome.runtime.sendMessage(request)
    if (source.kind === 'voice' && !contextWatcherStoppedRef.current) {
      contextWatcherStoppedRef.current = true
      stopContextChangeWatcher()
    }
    if (gestureCandidates.length > 0) onGestureCandidatesUsed()
  }

  async function startVoiceTurn(blob: Blob, contentType: string) {
    await sendTurnRequest({ kind: 'voice', blob, contentType }, null)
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

    hasSession().then((ok) => {
      if (!cancelled) setIsUnauthenticated(!ok)
    })

    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    loadTaskState().then((task) => {
      if (cancelled) return
      if (!task || task.status !== 'active' || isTaskExpired(task)) {
        onThinkingChange?.(false)
        return
      }
      if (task.hostname !== window.location.hostname) {
        clearTaskState()
        onThinkingChange?.(false)
        return
      }

      setTaskState(task)
      appendMessages(createMessage('ai', `Picking back up: "${task.userRequest}"...`))
      runLoop(task.userRequest, {
        taskId: task.taskId,
        lastInteraction: task.lastInteraction,
        plan: task.plan,
        iterationCount: task.iterationCount,
      })
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false

    loadTeachState().then((teach) => {
      if (cancelled || !teach) return
      if (isTeachExpired(teach) || teach.hostname !== window.location.hostname) {
        clearTeachState()
        return
      }

      teachMode.restore(teach)
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false

    loadPendingReply().then((pending) => {
      if (cancelled || !pending) return
      if (isPendingReplyExpired(pending) || pending.hostname !== window.location.hostname) return

      const expected = pending.expectedPage.trim().toLowerCase()
      const landingMatched =
        expected !== '' &&
        `${document.title} ${window.location.href}`.toLowerCase().includes(expected)

      startProactiveTurn({
        unspokenText: pending.unspokenText,
        expectedPage: pending.expectedPage,
        landingMatched,
      })
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false

    loadAgentJobs().then(async (jobs) => {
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
          response.deliveredAt === null &&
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
      if (toAnnounce[0]) announceFinishedJob(toAnnounce[0])
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (activeJobs.length === 0) return

    let cancelled = false

    const timer = setTimeout(async () => {
      const results = await Promise.all(
        activeJobs.map(async (job) => ({ job, response: await fetchJobResult(job.jobId) })),
      )
      if (cancelled) return

      const toAnnounce: AgentJob[] = []

      for (const { job, response } of results) {
        if (
          (response.kind === 'succeeded' || response.kind === 'failed') &&
          response.deliveredAt === null &&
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

      if (toAnnounce[0]) announceFinishedJob(toAnnounce[0])
    }, 5000)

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
      if (!pending || pending.finished || !pending.unspokenText.trim()) return

      savePendingReply({
        unspokenText: pending.unspokenText,
        expectedPage: pending.expectedPage,
        hostname: window.location.hostname,
        updatedAt: Date.now(),
      })
    }

    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [])

  const voice = useVoiceInput({
    onRecording: (blob, contentType) => {
      startVoiceTurn(blob, contentType)
    },
    onError: (reason) => {
      const message = describeVoiceError(reason)
      if (message) {
        appendMessages(createAiMessage(message))
      } else {
        stopAllAudio()
        setIsAwaitingSpeech(false)
        onSpeakingChange?.(false)
      }
    },
    onStateChange: (nextState) => {
      if (nextState === 'listening') {
        contextWatcherStoppedRef.current = false
        startContextChangeWatcher()
      } else if (
        (nextState === 'idle' || nextState === 'error') &&
        !contextWatcherStoppedRef.current
      ) {
        contextWatcherStoppedRef.current = true
        stopContextChangeWatcher()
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
    teachMode.interrupt()
    jevLoopControllerRef.current?.abort()
    annotationControllerRef.current?.abort()
    voice.start()
  }

  useVoiceShortcut({ onTrigger: toggleVoiceInput })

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
    messages,
    isUnauthenticated,
    workspaceBlocks,
    isWorkspaceOpen,
    dismissWorkspace,
    discovery,
  }
}
