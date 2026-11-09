import { useState } from 'react'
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
import { isJevThinking, useJevLive } from '@/execution/jevLive'
import type { JevLiveState } from '@/execution/jevLive'
import type { ActionHandlers } from '@/execution/stepExecutor'
import type { DiscoveryUpdate } from '@/types/discovery'
import type { VoiceState } from '@/services/voice'

import { DiscoveryPanel } from './panels/DiscoveryPanel'
import { JevPanel } from './panels/JevPanel'
import { ErrorNote } from './panels/ErrorNote'
import { PanelHost } from './panels/PanelHost'
import { ShortcutNote } from './panels/ShortcutNote'

const CURSOR_COLOR = 'var(--bui-primary)'

type ElementActions = ReturnType<typeof useElementActions>

function handlersFor(element: ElementActions): ActionHandlers {
  return {
    onPointToElement: element.pointToElement,
    onScrollToElement: element.scrollToElement,
    onClickElement: element.clickElement,
    onFillElement: element.fillElement,
    onPressKey: element.pressKeyOn,
    onSlide: element.slideElement,
  }
}

function isWorkingQuietly(
  isResearching: boolean,
  discovery: DiscoveryUpdate | null,
  jev: JevLiveState | null,
): boolean {
  return isResearching || discovery?.status === 'exploring' || isJevThinking(jev)
}

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, isDrawing, moveTo, trace } = useCursorTarget(x, y)
  const errorNotice = useErrorNotice()
  const shortcutNote = useShortcutNote()
  const jevState = useJevLive()
  usePageMapShortcut()
  const elementActions = useElementActions(moveTo)
  const { ripple, cursorPressed, isAnticipating } = elementActions
  const isGestureHeld = useGestureShortcut()
  const isGestureActive = isGestureHeld && voiceState === 'listening'
  const isBuiQuiet = voiceState === 'idle' && !isThinking && !isAwaitingSpeech && !isSpeaking
  useGestureSketch(x, y, isMouseVisible && isGestureActive, isBuiQuiet)
  const gesturesRef = useGestureCapture(x, y, isGestureActive, voiceState === 'listening')

  const conversation = useBuiConversation({
    actions: handlersFor(elementActions),
    onReadRelatedStatus: elementActions.readRelatedStatus,
    onTraceCursor: trace,
    onThinkingChange: setIsThinking,
    onVoiceStateChange: setVoiceState,
    onAwaitingSpeechChange: setIsAwaitingSpeech,
    onSpeakingChange: setIsSpeaking,
    onAudioErrorChange: setHasAudioError,
    gesturesRef,
  })
  const { discovery } = conversation
  const isSpaceHeld = useSpaceKey({ hold: IS_DEVELOPMENT, onDoubleTap: conversation.panel.toggle })
  useDevPanelBridge({ ask: conversation.askFromPanel, openPanel: conversation.panel.open })

  const cursorMode = cursorModeFor({
    listening: voiceState === 'listening',
    drawing: isDrawing,
    speaking: isSpeaking,
    waiting: isAwaitingSpeech,
    thinking: isWorkingQuietly(conversation.isResearching, discovery, jevState),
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
