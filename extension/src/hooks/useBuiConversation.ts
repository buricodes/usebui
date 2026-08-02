import { useEffect, useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import { useSpeechInput } from '@/hooks/useSpeechInput'
import { useVoiceShortcut } from '@/hooks/useVoiceShortcut'
import { createStepExecutor } from '@/execution/executeStep'
import type { ActionHandlers } from '@/execution/executeStep'
import { runExecutionLoop } from '@/execution/executionLoop'
import type { ExecutionSeed, ExecutionStep } from '@/execution/executionLoop'
import { useSession } from '@/session/useSession'
import { isTaskExpired } from '@/session/taskState'
import type { TaskState } from '@/session/taskState'
import { clearTaskState, loadTaskState, saveTaskState } from '@/services/tasks/taskClient'
import type { SpeechErrorReason } from '@/services/speech'
import { speakText } from '@/services/tts'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000

export type MicState = 'idle' | 'listening' | 'processing'

type BuiConversationHandlers = ActionHandlers & {
  onThinkingChange?: (thinking: boolean) => void
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onThinkingChange,
}: BuiConversationHandlers) {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [focusToken, setFocusToken] = useState(0)
  const [focusGuardUntil, setFocusGuardUntil] = useState(0)
  const [isResolving, setIsResolving] = useState(false)
  const { taskState, setTaskState, clearTask } = useSession()
  const { messages, createMessage, appendMessages, resetMessages } =
    useChatMessages(MAX_VISIBLE_MESSAGES)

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
    speakText(text)
    return createMessage('ai', text)
  }

  function describeSpeechError(reason: SpeechErrorReason): string | null {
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
    setIsResolving(true)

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
    setIsResolving(false)
    refocusInput()
    setQuestion('')
  }

  async function handleSubmit(value: string) {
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

  const speech = useSpeechInput({
    onTranscript: (transcript, isFinal) => {
      setQuestion(transcript)
      if (isFinal && transcript.trim()) {
        handleSubmit(transcript.trim())
      }
    },
    onError: (reason) => {
      setQuestion('')
      const message = describeSpeechError(reason)
      if (message) appendMessages(createAiMessage(message))
      refocusInput()
    },
  })

  function toggleVoiceInput() {
    if (speech.state === 'listening') {
      speech.stop()
      return
    }
    if (!isInputOpen) openInput()
    speech.start()
  }

  useVoiceShortcut({ onTrigger: toggleVoiceInput })

  const micState: MicState =
    speech.state === 'listening' ? 'listening' : isResolving ? 'processing' : 'idle'

  return {
    messages,
    isInputOpen,
    question,
    setQuestion,
    focusToken,
    focusGuardUntil,
    micState,
    openInput,
    closeInput,
    handleSubmit,
    toggleVoiceInput,
  }
}
