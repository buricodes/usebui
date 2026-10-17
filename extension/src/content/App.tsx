import { useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'

import {
  ClickRipple,
  Cursor,
  cursorModeFor,
  useCursorTarget,
  useGestureSketch,
  useMousePosition,
} from '@/cursor'
import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useGestureCapture } from '@/hooks/useGestureCapture'
import type { GestureCandidate } from '@/types/api/models.generated'
import {
  useDevPanelBridge,
  useGestureShortcut,
  usePageMapShortcut,
  useSpaceKey,
} from '@/hooks/shortcuts'
import { useElementActions } from '@/browser/actions/useElementActions'
import { IS_DEVELOPMENT } from '@/lib/env'
import { useErrorNotice } from '@/lib/errorNotice'
import { useShortcutNote } from '@/lib/shortcutNote'
import { useJevLive } from '@/execution/jevLive'
import type { VoiceState } from '@/services/voice'

import { DiscoveryPanel } from './panels/DiscoveryPanel'
import { JevPanel } from './panels/JevPanel'
import { ErrorNote } from './panels/ErrorNote'
import { PanelHost } from './panels/PanelHost'
import { ShortcutNote } from './panels/ShortcutNote'

const CURSOR_COLOR = 'var(--bui-primary)'

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const gestureCandidatesRef = useRef<GestureCandidate[]>([])
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, isDrawing, moveTo, trace } = useCursorTarget(x, y)
  const errorNotice = useErrorNotice()
  const shortcutNote = useShortcutNote()
  const jevState = useJevLive()
  usePageMapShortcut()
  const {
    ripple,
    cursorPressed,
    isAnticipating,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    pressKeyOn,
    slideElement,
    readRelatedStatus,
  } = useElementActions(moveTo)
  const isGestureHeld = useGestureShortcut()
  const isGestureActive = isGestureHeld && voiceState === 'listening'
  const isBuiQuiet = voiceState === 'idle' && !isThinking && !isAwaitingSpeech && !isSpeaking
  useGestureSketch(x, y, isMouseVisible && isGestureActive, isBuiQuiet)
  useGestureCapture(x, y, isGestureActive, (candidates) => {
    gestureCandidatesRef.current = candidates
  })

  const conversation = useBuiConversation({
    actions: {
      onPointToElement: pointToElement,
      onScrollToElement: scrollToElement,
      onClickElement: clickElement,
      onFillElement: fillElement,
      onPressKey: pressKeyOn,
      onSlide: slideElement,
    },
    onReadRelatedStatus: readRelatedStatus,
    onTraceCursor: trace,
    onThinkingChange: setIsThinking,
    onVoiceStateChange: setVoiceState,
    onAwaitingSpeechChange: setIsAwaitingSpeech,
    onSpeakingChange: setIsSpeaking,
    onAudioErrorChange: setHasAudioError,
    gestureCandidatesRef,
  })
  const { discovery } = conversation
  const isSpaceHeld = useSpaceKey({ hold: IS_DEVELOPMENT, onDoubleTap: conversation.panel.toggle })
  useDevPanelBridge({ ask: conversation.askFromPanel, openPanel: conversation.panel.open })

  const cursorMode = cursorModeFor({
    listening: voiceState === 'listening',
    drawing: isDrawing,
    speaking: isSpeaking,
    waiting: isAwaitingSpeech,
    thinking: conversation.isResearching || discovery?.status === 'exploring',
    signedOut: conversation.isUnauthenticated,
  })

  return (
    <>
      <Cursor
        color={CURSOR_COLOR}
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding || isThinking || cursorMode !== 'pointer'}
        pressed={cursorPressed}
        anticipating={isAnticipating}
        mode={cursorMode}
        hasAudioError={hasAudioError}
      />
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} color={CURSOR_COLOR} />}
      <AnimatePresence>
        {IS_DEVELOPMENT && discovery && (
          <DiscoveryPanel key={discovery.jobId} update={discovery} x={targetX} y={targetY} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isSpaceHeld && <JevPanel key="jev-panel" state={jevState} x={targetX} y={targetY} />}
      </AnimatePresence>
      {errorNotice && (
        <ErrorNote key={errorNotice.id} notice={errorNotice} x={targetX} y={targetY} />
      )}
      {shortcutNote && (
        <ShortcutNote key={shortcutNote.id} note={shortcutNote} x={targetX} y={targetY} />
      )}
      <PanelHost conversation={conversation} />
    </>
  )
}
