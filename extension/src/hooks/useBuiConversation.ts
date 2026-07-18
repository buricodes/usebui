import { useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import { useSpeechInput } from '@/hooks/useSpeechInput'
import { useVoiceShortcut } from '@/hooks/useVoiceShortcut'
import { wait } from '@/lib/timing'
import { createStepExecutor } from '@/execution/executeStep'
import { runExecutionLoop } from '@/execution/executionLoop'
import { useSession } from '@/session/useSession'
import type { SpeechErrorReason } from '@/services/speech'
import { speakText } from '@/services/tts'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000
const MIN_THINKING_DURATION_MS = 2000

export type MicState = 'idle' | 'listening' | 'processing'

type LocateFn = (target: string) => Promise<boolean>
type FillFn = (target: string, value: string) => Promise<{ found: boolean; valueConfirmed: boolean }>
type AutofillFn = () => Promise<number>

type BuiConversationHandlers = {
  onPointToElement: LocateFn
  onScrollToElement: LocateFn
  onClickElement: LocateFn
  onFillElement: FillFn
  onAutofillFields: AutofillFn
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
  const { lastInteraction, recordInteraction, clearInteraction } = useSession()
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

  async function handleSubmit(value: string) {
    appendMessages(createMessage('user', value))

    onThinkingChange?.(true)
    setIsResolving(true)

    await Promise.all([
      runExecutionLoop(value, lastInteraction, executeStep, (step) => {
        if (step.kind === 'reply') {
          appendMessages(createAiMessage(step.action.text))
        } else if (step.kind === 'action') {
          recordInteraction({
            userRequest: value,
            action: step.action,
            verification: step.verification,
          })
          appendMessages(createAiMessage(step.message))
        } else if (step.kind === 'capped') {
          appendMessages(
            createAiMessage(
              "I've taken a few steps already — let me know if you'd like me to keep going.",
            ),
          )
        } else if (step.kind === 'stuck') {
          clearInteraction()
          appendMessages(
            createAiMessage(
              "I tried that and nothing happened — could you point me at the exact button or field?",
            ),
          )
        } else if (step.kind === 'already-done') {
          appendMessages(createAiMessage("Looks like that's already done!"))
        } else {
          appendMessages(createAiMessage('Something went wrong trying to do that.'))
        }
      }),
      wait(MIN_THINKING_DURATION_MS),
    ])

    onThinkingChange?.(false)
    setIsResolving(false)
    refocusInput()
    setQuestion('')
  }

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
