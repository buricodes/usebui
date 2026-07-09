import { useState } from 'react'
import { Mic, Sparkles } from 'lucide-react'

import type { ChatMessage } from '@/types/chat'

import { AIOutput } from './AIOutput'
import { UserInput } from './UserInput'
import { UserMessage } from './UserMessage'

const PLACEHOLDER_ANSWER =
  "Got it — thanks for trying Bui. Real AI responses aren't wired up yet, this just confirms your question came through."

export function FloatingDock() {
  const [isInputOpen, setIsInputOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])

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
    setMessages([
      { role: 'user', text: value },
      { role: 'ai', text: PLACEHOLDER_ANSWER },
    ])
    setQuestion('')
    setIsInputOpen(false)
  }

  return (
    <div className="bui-dock-root">
      {(messages.length > 0 || isInputOpen) && (
        <div className="bui-dock-messages">
          {messages.map((message, index) =>
            message.role === 'user' ? (
              <UserMessage key={index} text={message.text} />
            ) : (
              <AIOutput key={index} text={message.text} />
            ),
          )}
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
