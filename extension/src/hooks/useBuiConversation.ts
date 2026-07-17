import { useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import { useSpeechInput } from '@/hooks/useSpeechInput'
import { useVoiceShortcut } from '@/hooks/useVoiceShortcut'
import { pushDebugLogs } from '@/lib/debugLog'
import { wait } from '@/lib/timing'
import { resolveBuiAction } from '@/services/resolveBuiAction'
import type { BuiAction, LastInteraction } from '@/services/resolveBuiAction'
import { withVerification } from '@/services/browserContext/withVerification'
import type { SpeechErrorReason } from '@/services/speech'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import { normalizeSearchInput } from '@/services/tabs/searchQuery'
import { speakText } from '@/services/tts'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000
const MIN_THINKING_DURATION_MS = 2000

export type MicState = 'idle' | 'listening' | 'processing'

type LocateFn = (target: string) => Promise<boolean>
type FillFn = (target: string, value: string) => Promise<boolean>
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
  const [lastInteraction, setLastInteraction] = useState<LastInteraction | undefined>(undefined)
  const { messages, createMessage, appendMessages, resetMessages } =
    useChatMessages(MAX_VISIBLE_MESSAGES)

  function refocusInput() {
    setFocusToken((token) => token + 1)
    setFocusGuardUntil(Date.now() + FOCUS_GUARD_DURATION_MS)
  }

  function createAiMessage(text: string) {
    speakText(text)
    return createMessage('ai', text)
  }

  function runAction<T>(
    action: BuiAction,
    userRequest: string,
    perform: () => Promise<T>,
    formatMessage: (result: T) => string,
  ) {
    withVerification(perform)
      .then(({ result, verification }) => {
        setLastInteraction({ userRequest, action, verification })
        pushDebugLogs([`[verify] ${JSON.stringify(verification)}`])
        appendMessages(createAiMessage(formatMessage(result)))
        refocusInput()
      })
      .catch(() => {
        appendMessages(createAiMessage('Something went wrong trying to do that.'))
        refocusInput()
      })
  }

  function foundMessage(target: string, successMessage: string) {
    return (found: boolean) =>
      found ? successMessage : `I couldn't find "${target}" on this page.`
  }

  function openSearch(query: string): Promise<boolean> {
    chrome.runtime.sendMessage({ type: BUI_OPEN_URL_MESSAGE, url: normalizeSearchInput(query) })
    return Promise.resolve(true)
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
    const userMessage = createMessage('user', value)

    if (lastInteraction) {
      pushDebugLogs([`[session] previous interaction: ${JSON.stringify(lastInteraction)}`])
    }

    onThinkingChange?.(true)
    setIsResolving(true)
    const [action] = await Promise.all([
      resolveBuiAction(value, lastInteraction),
      wait(MIN_THINKING_DURATION_MS),
    ])
    onThinkingChange?.(false)
    setIsResolving(false)
    pushDebugLogs([`[action] ${JSON.stringify(action)}`])

    if (action.type === 'point') {
      appendMessages(userMessage)
      runAction(
        action,
        value,
        () => onPointToElement(action.target),
        foundMessage(action.target, 'Found it.'),
      )
    } else if (action.type === 'scroll') {
      appendMessages(userMessage)
      runAction(
        action,
        value,
        () => onScrollToElement(action.target),
        foundMessage(action.target, 'Scrolled there.'),
      )
    } else if (action.type === 'click') {
      appendMessages(userMessage)
      runAction(
        action,
        value,
        () => onClickElement(action.target),
        foundMessage(action.target, 'Clicked it.'),
      )
    } else if (action.type === 'fill') {
      appendMessages(userMessage)
      runAction(
        action,
        value,
        () => onFillElement(action.target, action.value),
        foundMessage(action.target, 'Done.'),
      )
    } else if (action.type === 'autofill') {
      appendMessages(userMessage)
      runAction(action, value, onAutofillFields, (count) =>
        count > 0 ? `Filled ${count} field${count === 1 ? '' : 's'}.` : 'Nothing empty to fill.',
      )
    } else if (action.type === 'search') {
      appendMessages(userMessage)
      runAction(
        action,
        value,
        () => openSearch(action.query),
        () => 'Opened that in a new tab.',
      )
    } else {
      appendMessages(userMessage, createAiMessage(action.text))
      refocusInput()
    }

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
