import { useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Mic, Sparkles } from 'lucide-react'

import { getBuiResponse } from '@/services/buiResponder'
import type { ChatMessage, ChatRole } from '@/types/chat'

import { AIOutput } from './AIOutput'
import { UserInput } from './UserInput'
import { UserMessage } from './UserMessage'

const MAX_VISIBLE_MESSAGES = 5

export function FloatingDock() {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const nextMessageId = useRef(0)

  function createMessage(role: ChatRole, text: string): ChatMessage {
    nextMessageId.current += 1
    return { id: String(nextMessageId.current), role, text }
  }

  function openInput() {
    setMessages([])
    setQuestion('')
    setIsInputOpen(true)
  }

  function closeInput() {
    setIsInputOpen(false)
    setQuestion('')
  }

  function handleSubmit(value: string) {
    const userMessage = createMessage('user', value)
    const aiMessage = createMessage('ai', getBuiResponse(value))
    setMessages((prev) => [...prev, userMessage, aiMessage].slice(-MAX_VISIBLE_MESSAGES))
    setQuestion('')
  }

  return (
    <div className="bui-dock-root">
      {(messages.length > 0 || isInputOpen) && (
        <div className="bui-dock-messages">
          <AnimatePresence initial={false}>
            {messages.map((message) => (
              <motion.div
                key={message.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                {message.role === 'user' ? (
                  <UserMessage text={message.text} />
                ) : (
                  <AIOutput text={message.text} />
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          {isInputOpen && (
            <UserInput
              value={question}
              onChange={setQuestion}
              onSubmit={handleSubmit}
              onCancel={closeInput}
            />
          )}
        </div>
      )}

      <div className="bui-dock-buttons">
        <button type="button" aria-label="Talk to Bui" className="bui-dock-btn bui-dock-btn--mic">
          <Mic size={18} />
        </button>
        <button
          type="button"
          aria-label={isInputOpen ? 'Close input' : 'Ask Bui'}
          className="bui-dock-btn bui-dock-btn--primary"
          onClick={() => (isInputOpen ? closeInput() : openInput())}
        >
          <Sparkles size={26} />
        </button>
      </div>
    </div>
  )
}
