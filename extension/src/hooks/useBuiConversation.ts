import { useState } from 'react'

import { useChatMessages } from '@/hooks/useChatMessages'
import { resolveBuiAction } from '@/services/resolveBuiAction'

const MAX_VISIBLE_MESSAGES = 5
const FOCUS_GUARD_DURATION_MS = 1000

type LocateFn = (target: string) => Promise<boolean>

type BuiConversationHandlers = {
  onPointToElement: LocateFn
  onScrollToElement: LocateFn
  onClickElement: LocateFn
}

export function useBuiConversation({
  onPointToElement,
  onScrollToElement,
  onClickElement,
}: BuiConversationHandlers) {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [focusToken, setFocusToken] = useState(0)
  const [focusGuardUntil, setFocusGuardUntil] = useState(0)
  const { messages, createMessage, appendMessages, resetMessages } =
    useChatMessages(MAX_VISIBLE_MESSAGES)

  function refocusInput() {
    setFocusToken((token) => token + 1)
    setFocusGuardUntil(Date.now() + FOCUS_GUARD_DURATION_MS)
  }

  function runLocateAction(target: string, locate: LocateFn, foundMessage: string) {
    locate(target)
      .then((found) => {
        appendMessages(
          createMessage('ai', found ? foundMessage : `I couldn't find "${target}" on this page.`),
        )
        refocusInput()
      })
      .catch(() => {
        appendMessages(createMessage('ai', 'Something went wrong trying to do that.'))
        refocusInput()
      })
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
    const action = await resolveBuiAction(value)

    if (action.type === 'point') {
      appendMessages(userMessage)
      runLocateAction(action.target, onPointToElement, 'Found it.')
    } else if (action.type === 'scroll') {
      appendMessages(userMessage)
      runLocateAction(action.target, onScrollToElement, 'Scrolled there.')
    } else if (action.type === 'click') {
      appendMessages(userMessage)
      runLocateAction(action.target, onClickElement, 'Clicked it.')
    } else {
      appendMessages(userMessage, createMessage('ai', action.text))
      refocusInput()
    }

    setQuestion('')
  }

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
