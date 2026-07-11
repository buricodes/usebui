import { AnimatePresence, motion } from 'motion/react'
import { Mic, Sparkles } from 'lucide-react'

import { useBuiConversation } from '@/hooks/useBuiConversation'

import { AIOutput } from './AIOutput'
import { UserInput } from './UserInput'
import { UserMessage } from './UserMessage'

type FloatingDockProps = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
}

export function FloatingDock({
  onPointToElement,
  onScrollToElement,
  onClickElement,
}: FloatingDockProps) {
  const {
    messages,
    isInputOpen,
    question,
    setQuestion,
    focusToken,
    focusGuardUntil,
    openInput,
    closeInput,
    handleSubmit,
  } = useBuiConversation({ onPointToElement, onScrollToElement, onClickElement })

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
              focusToken={focusToken}
              focusGuardUntil={focusGuardUntil}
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
