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
import { unlockAudioContext } from '@/services/tts'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000
const AWAITING_SPEECH_TIMEOUT_MS = 15000

type BuiConversationHandlers = ActionHandlers & {
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onAudioErrorChange,
}: BuiConversationHandlers) {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [focusToken, setFocusToken] = useState(0)
  const [focusGuardUntil, setFocusGuardUntil] = useState(0)
  const [isAwaitingSpeech, setIsAwaitingSpeechState] = useState(false)
  const firedFillerForThisRequestRef = useRef(false)
  const { taskState, setTaskState, clearTask } = useSession()
  const { messages, createMessage, appendMessages, resetMessages } =
    useChatMessages(MAX_VISIBLE_MESSAGES)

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

  async function runLoop(userRequest: string, seed: ExecutionSeed) {
    onThinkingChange?.(true)
    // INFO: consumes the per-request flag set by the transcribing trigger, not isAwaitingSpeech — that can be stale.
    const skipFiller = firedFillerForThisRequestRef.current
    firedFillerForThisRequestRef.current = false
    setIsAwaitingSpeech(true)
    setAudioError(false)
    ttsPlayback.stop()
    if (!skipFiller) fillerAudio.start('beginning')

    function onStep(step: ExecutionStep) {
      switch (step.kind) {
        case 'reply':
          appendMessages(createAiMessage(step.action.text))
          break
        case 'action':
          appendMessages(createMessage('ai', step.message))
          break
        case 'capped':
          appendMessages(
            createAiMessage(
              "I've taken a few steps already — let me know if you'd like me to keep going.",
            ),
          )
          break
        case 'stuck':
          appendMessages(
            createAiMessage(
              'I tried that and nothing happened — could you point me at the exact button or field?',
            ),
          )
          break
        case 'already-done':
          appendMessages(createAiMessage("Looks like that's already done!"))
          break
        case 'error':
          appendMessages(createAiMessage('Something went wrong trying to do that.'))
          break
      }
    }

    async function onPersist(task: TaskState) {
      setTaskState(task)
      await saveTaskState(task)
    }

    async function onTerminal() {
      clearTask()
      await clearTaskState()
    }

    await runExecutionLoop(userRequest, seed, executeStep, onStep, onPersist, onTerminal)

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

  const voice = useVoiceInput({
    onTranscript: (transcript, isFinal) => {
      setQuestion(transcript)
      if (isFinal && transcript.trim()) {
        handleSubmit(transcript.trim())
      }
    },
    onError: (reason) => {
      setQuestion('')
      // INFO: neither branch below goes through runLoop, so this flag must be reset here too.
      firedFillerForThisRequestRef.current = false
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
      if (nextState === 'transcribing') {
        setIsAwaitingSpeech(true)
        ttsPlayback.stop()
        fillerAudio.start('beginning')
        firedFillerForThisRequestRef.current = true
      }
      onVoiceStateChange?.(nextState)
    },
  })

  function toggleVoiceInput() {
    unlockAudioContext()
    if (voice.state === 'listening') {
      voice.stop()
      return
    }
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
