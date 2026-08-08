import { useEffect, useRef, useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import { useVoiceInput } from '@/hooks/useVoiceInput'
import { useVoiceShortcut } from '@/hooks/useVoiceShortcut'
import { createStepExecutor } from '@/execution/executeStep'
import type { ActionHandlers } from '@/execution/executeStep'
import { runExecutionLoop } from '@/execution/executionLoop'
import type { ExecutionSeed, ExecutionStep } from '@/execution/executionLoop'
import { useSession } from '@/session/useSession'
import { isTaskExpired } from '@/session/taskState'
import type { TaskState } from '@/session/taskState'
import { clearTaskState, loadTaskState, saveTaskState } from '@/services/tasks/taskClient'
import type { VoiceErrorReason, VoiceState } from '@/services/voice'
import { useFillerAudio } from '@/hooks/useFillerAudio'
import { useTtsPlayback } from '@/hooks/useTtsPlayback'
import { useTeachMode } from '@/hooks/useTeachMode'
import type { TeachStatus } from '@/hooks/useTeachMode'
import { narrateStep } from '@/narration'
import type { NarratedMessage } from '@/narration'
import { createTurnAudioQueue, unlockAudioContext } from '@/services/tts'
import type { AudioChunk, TurnAudioQueue } from '@/services/tts'
import { BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE } from '@/services/turn'
import type { TurnEventMessage, TurnMessageRequest } from '@/services/turn'
import { parseBuiAction } from '@/ai/actionSchema'
import { getBrowserContext } from '@/browser/context'
import { arrayBufferToBase64 } from '@/utils/audioEncoding'
import { pushDebugLogs } from '@/lib/debugLog'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000
const AWAITING_SPEECH_TIMEOUT_MS = 15000
const STT_PROVIDER = 'elevenlabs'

type BuiConversationHandlers = ActionHandlers & {
  onReadRelatedStatus: (target: string) => Promise<string | undefined>
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
  onTeachStatusChange?: (status: TeachStatus) => void
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onReadRelatedStatus,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onAudioErrorChange,
  onTeachStatusChange,
}: BuiConversationHandlers) {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [focusToken, setFocusToken] = useState(0)
  const [focusGuardUntil, setFocusGuardUntil] = useState(0)
  const [isAwaitingSpeech, setIsAwaitingSpeechState] = useState(false)
  const { taskState, setTaskState, clearTask } = useSession()
  const { messages, createMessage, appendMessages, updateMessageText, resetMessages } =
    useChatMessages(MAX_VISIBLE_MESSAGES)
  const activeAudioQueueRef = useRef<TurnAudioQueue | null>(null)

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
  }

  const fillerAudio = useFillerAudio(handleAudioError)
  const ttsPlayback = useTtsPlayback(handleAudioError)

  function stopAllAudio() {
    fillerAudio.stop()
    ttsPlayback.stop()
  }

  const teachMode = useTeachMode({
    onPointToElement,
    speak: ttsPlayback.speak,
    stopSpeaking: ttsPlayback.stop,
    onNarrate: (text) => appendMessages(createMessage('ai', text)),
  })

  useEffect(() => {
    onTeachStatusChange?.(teachMode.status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachMode.status])

  const executeStep = createStepExecutor({
    onPointToElement,
    onScrollToElement,
    onClickElement,
    onFillElement,
    onAutofillFields,
  })

  function refocusInput() {
    setFocusToken((token) => token + 1)
    setFocusGuardUntil(Date.now() + FOCUS_GUARD_DURATION_MS)
  }

  function createAiMessage(text: string) {
    ttsPlayback.speak(text, () => {
      fillerAudio.stop()
      setIsAwaitingSpeech(false)
    })
    return createMessage('ai', text)
  }

  function applyNarration(narrated: NarratedMessage | null) {
    if (!narrated) return
    if (narrated.chat) appendMessages(createMessage('ai', narrated.chat))
    if (narrated.speech) {
      ttsPlayback.speak(narrated.speech, () => {
        fillerAudio.stop()
        setIsAwaitingSpeech(false)
      })
    }
  }

  function describeVoiceError(reason: VoiceErrorReason): string | null {
    switch (reason) {
      case 'permission-denied':
        return "I need microphone access — check this site's permissions and try again."
      case 'no-speech':
        return "I didn't catch that — try again."
      case 'network':
        return 'Having trouble reaching the speech service — try again.'
      case 'unavailable':
        return "I couldn't find a microphone."
      case 'aborted':
        return null
      default:
        return 'Something went wrong trying to listen.'
    }
  }

  function openInput() {
    resetMessages()
    setQuestion('')
    setIsInputOpen(true)
  }

  function closeInput() {
    setIsInputOpen(false)
    setQuestion('')
  }

  function beginTurn() {
    onThinkingChange?.(true)
    setIsAwaitingSpeech(true)
    setAudioError(false)
    ttsPlayback.stop()
    fillerAudio.start('beginning')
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
      onPersist,
      onTerminal,
      onReadRelatedStatus,
    )

    onThinkingChange?.(false)
    refocusInput()
    setQuestion('')
  }

  async function handleSubmit(value: string) {
    unlockAudioContext()
    appendMessages(createMessage('user', value))
    await runLoop(value, {
      taskId: crypto.randomUUID(),
      lastInteraction: taskState?.lastInteraction,
      plan: taskState?.plan ?? [],
      iterationCount: 0,
    })
  }

  useEffect(() => {
    let cancelled = false

    loadTaskState().then((task) => {
      if (cancelled) return
      if (!task || task.status !== 'active' || isTaskExpired(task)) {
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

  async function startVoiceTurn(blob: Blob, contentType: string) {
    const turnId = crypto.randomUUID()
    beginTurn()

    const audioQueue = createTurnAudioQueue(
      (sentenceIndex, error) =>
        pushDebugLogs([
          `[turn] sentence ${sentenceIndex} degraded: ${error instanceof Error ? error.message : String(error)}`,
        ]),
      () => fillerAudio.stop(),
    )
    activeAudioQueueRef.current = audioQueue

    let sentenceText = ''
    let aiMessageId: string | null = null

    function finish(error?: { reason: VoiceErrorReason }) {
      chrome.runtime.onMessage.removeListener(handleMessage)
      if (error) audioQueue.cancel()
      voice.finishTurn(error)
      onThinkingChange?.(false)
      setIsAwaitingSpeech(false)
      refocusInput()
      setQuestion('')
    }

    async function handleAction(data: unknown, transcriptText: string) {
      const resolved = parseBuiAction(data)
      if (!resolved || resolved.action.type === 'reply') return
      const action = resolved.action

      if (action.type === 'teach') {
        teachMode.start(action.steps, action.closing)
        return
      }

      const task: TaskState = {
        taskId: turnId,
        userRequest: transcriptText,
        plan: [],
        lastInteraction: undefined,
        iterationCount: 0,
        updatedAt: Date.now(),
        status: 'active',
      }

      try {
        const { verification, events } = await executeStep(action, task)
        applyNarration(narrateStep({ kind: 'action', action, verification, events }))
      } catch {
        applyNarration(narrateStep({ kind: 'error' }))
      }
    }

    let transcriptText = ''

    function handleMessage(message: TurnEventMessage) {
      if (message?.type !== BUI_TURN_EVENT_MESSAGE || message.turnId !== turnId) return

      switch (message.event) {
        case 'transcript.final': {
          const { text } = message.data as { text: string }
          transcriptText = text
          setQuestion(text)
          appendMessages(createMessage('user', text))
          break
        }
        case 'action':
          handleAction(message.data, transcriptText)
          break
        case 'reply.sentence': {
          const { text } = message.data as { text: string }
          sentenceText = sentenceText ? `${sentenceText} ${text}` : text
          if (aiMessageId === null) {
            const aiMessage = createMessage('ai', sentenceText)
            aiMessageId = aiMessage.id
            appendMessages(aiMessage)
          } else {
            updateMessageText(aiMessageId, sentenceText)
          }
          break
        }
        case 'audio.chunk':
          audioQueue.enqueue(message.data as AudioChunk)
          break
        case 'error': {
          const { stage, message: errorMessage } = message.data as {
            stage: string
            message: string
          }
          pushDebugLogs([`[turn] ${stage} error: ${errorMessage}`])
          if (stage === 'stt' || stage === 'llm') {
            appendMessages(
              createAiMessage('Having trouble reaching the speech service — try again.'),
            )
            finish({ reason: 'network' })
          }
          break
        }
        case 'done':
          finish()
          break
        case 'turn.incomplete':
          finish({ reason: 'network' })
          break
      }
    }

    chrome.runtime.onMessage.addListener(handleMessage)

    const request: TurnMessageRequest = {
      type: BUI_TURN_MESSAGE,
      turnId,
      audio: arrayBufferToBase64(await blob.arrayBuffer()),
      contentType,
      sttProvider: STT_PROVIDER,
      context: JSON.stringify(getBrowserContext()),
      lastInteraction: taskState?.lastInteraction
        ? JSON.stringify(taskState.lastInteraction)
        : undefined,
      plan:
        taskState?.plan && taskState.plan.length > 0 ? JSON.stringify(taskState.plan) : undefined,
      teachContext:
        teachMode.status === 'paused'
          ? JSON.stringify({ steps: teachMode.steps, currentIndex: teachMode.currentIndex })
          : undefined,
    }
    chrome.runtime.sendMessage(request)
  }

  const voice = useVoiceInput({
    onRecording: (blob, contentType) => {
      startVoiceTurn(blob, contentType)
    },
    onError: (reason) => {
      setQuestion('')
      const message = describeVoiceError(reason)
      if (message) {
        appendMessages(createAiMessage(message))
      } else {
        stopAllAudio()
        setIsAwaitingSpeech(false)
      }
      refocusInput()
    },
    onStateChange: (nextState) => {
      onVoiceStateChange?.(nextState)
    },
  })

  function toggleVoiceInput() {
    unlockAudioContext()
    if (voice.state === 'listening') {
      voice.stop()
      return
    }
    stopAllAudio()
    teachMode.interrupt()
    activeAudioQueueRef.current?.cancel()
    if (!isInputOpen) openInput()
    voice.start()
  }

  useVoiceShortcut({ onTrigger: toggleVoiceInput })

  useEffect(() => {
    if (!isAwaitingSpeech) return
    const timer = setTimeout(() => {
      stopAllAudio()
      setIsAwaitingSpeech(false)
    }, AWAITING_SPEECH_TIMEOUT_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAwaitingSpeech])

  return {
    messages,
    isInputOpen,
    question,
    setQuestion,
    focusToken,
    focusGuardUntil,
    openInput,
    closeInput,
    handleSubmit,
  }
}
