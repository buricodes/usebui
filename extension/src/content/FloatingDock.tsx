import { useState } from 'react'

import { AnimatePresence, motion } from 'motion/react'
import { Lock, Mic, Moon, ScrollText, Sparkles, Sun, Unlock } from 'lucide-react'

import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useDebugLog } from '@/hooks/useDebugLog'
import { useDraggableDock } from '@/hooks/useDraggableDock'
import { useTheme } from '@/hooks/useTheme'
import type { FillResult } from '@/browser/actions/useElementActions'
import { IS_DEVELOPMENT } from '@/lib/env'

import { AIOutput } from './AIOutput'
import { DebugLogPanel } from './DebugLogPanel'
import { UserInput } from './UserInput'
import { UserMessage } from './UserMessage'

type FloatingDockProps = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
  onAutofillFields: () => Promise<number>
  onThinkingChange?: (thinking: boolean) => void
}

export function FloatingDock({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onThinkingChange,
}: FloatingDockProps) {
  const {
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
  } = useBuiConversation({
    onPointToElement,
    onScrollToElement,
    onClickElement,
    onFillElement,
    onAutofillFields,
    onThinkingChange,
  })
  const { isLocked, toggleLock, dragConstraintsRef, dragControls, handlePointerDown } =
    useDraggableDock()
  const { theme, toggleTheme } = useTheme()
  const [showLogs, setShowLogs] = useState(false)
  const debugLogEntries = useDebugLog()

  const micLabel =
    micState === 'listening'
      ? 'Listening…'
      : micState === 'processing'
        ? 'Processing…'
        : 'Talk to Bui'

  return (
    <>
      <div ref={dragConstraintsRef} className="bui-drag-bounds" />
      <motion.div
        className={['bui-dock-root', !isLocked && 'bui-dock-root--unlocked']
          .filter(Boolean)
          .join(' ')}
        drag={!isLocked}
        dragListener={false}
        dragControls={dragControls}
        onPointerDown={handlePointerDown}
        dragConstraints={dragConstraintsRef}
        dragElastic={0}
        dragMomentum={false}
      >
        {IS_DEVELOPMENT && showLogs ? (
          <div className="bui-dock-messages">
            <DebugLogPanel entries={debugLogEntries} />
          </div>
        ) : (
          (messages.length > 0 || isInputOpen) && (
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
          )
        )}

        <div className="bui-dock-buttons">
          <button
            type="button"
            aria-label={isLocked ? 'Unlock to move Bui' : 'Lock Bui in place'}
            className="bui-dock-btn bui-dock-btn--lock"
            onClick={toggleLock}
          >
            {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="bui-dock-btn bui-dock-btn--theme"
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          </button>
          {IS_DEVELOPMENT && (
            <button
              type="button"
              aria-label={showLogs ? 'Hide provider logs' : 'Show provider logs'}
              className={[
                'bui-dock-btn',
                'bui-dock-btn--logs',
                showLogs && 'bui-dock-btn--logs-active',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => setShowLogs((current) => !current)}
            >
              <ScrollText size={14} />
            </button>
          )}
          <button
            type="button"
            aria-label={micLabel}
            className={`bui-dock-btn bui-dock-btn--mic bui-dock-btn--mic-${micState}`}
            onClick={toggleVoiceInput}
          >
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
      </motion.div>
    </>
  )
}
