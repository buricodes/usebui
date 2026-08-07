import { useRef, useState } from 'react'

import type { ChatMessage, ChatRole } from '@/types/chat'

export function useChatMessages(maxVisible: number) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const nextMessageId = useRef(0)

  function createMessage(role: ChatRole, text: string): ChatMessage {
    nextMessageId.current += 1
    return { id: String(nextMessageId.current), role, text }
  }

  function appendMessages(...newMessages: ChatMessage[]) {
    setMessages((prev) => [...prev, ...newMessages].slice(-maxVisible))
  }

  function updateMessageText(id: string, text: string) {
    setMessages((prev) =>
      prev.map((message) => (message.id === id ? { ...message, text } : message)),
    )
  }

  function resetMessages() {
    setMessages([])
  }

  return { messages, createMessage, appendMessages, updateMessageText, resetMessages }
}
