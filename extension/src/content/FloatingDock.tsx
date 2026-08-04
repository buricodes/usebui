import { AnimatePresence, motion } from 'motion/react'
import { Lock, Unlock } from 'lucide-react'

import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useDraggableDock } from '@/hooks/useDraggableDock'
import type { FillResult } from '@/browser/actions/useElementActions'
import type { VoiceState } from '@/services/voice'

import { AIOutput } from './AIOutput'
import { UserInput } from './UserInput'
import { UserMessage } from './UserMessage'

type FloatingDockProps = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
  onAutofillFields: () => Promise<number>
  onThinkingChange?: (thinking: boolean) => void
  onVoiceStateChange?: (state: VoiceState) => void
  onAwaitingSpeechChange?: (waiting: boolean) => void
  onAudioErrorChange?: (hasError: boolean) => void
}

export function FloatingDock({
  onPointToElement,
  onScrollToElement,
  onClickElement,
  onFillElement,
  onAutofillFields,
  onThinkingChange,
  onVoiceStateChange,
  onAwaitingSpeechChange,
  onAudioErrorChange,
}: FloatingDockProps) {
  const {
    messages,
    isInputOpen,
    question,
    setQuestion,
    focusToken,
    focusGuardUntil,
    closeInput,
    handleSubmit,
  } = useBuiConversation({
    onPointToElement,
    onScrollToElement,
    onClickElement,
    onFillElement,
    onAutofillFields,
    onThinkingChange,
    onVoiceStateChange,
    onAwaitingSpeechChange,
    onAudioErrorChange,
  })
  const { isLocked, toggleLock, dragConstraintsRef, dragControls, handlePointerDown } =
    useDraggableDock()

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
          <button
            type="button"
            aria-label={isLocked ? 'Unlock to move Bui' : 'Lock Bui in place'}
            className="bui-dock-btn bui-dock-btn--lock"
            onClick={toggleLock}
          >
            {isLocked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
        </div>
      </motion.div>
    </>
  )
}
