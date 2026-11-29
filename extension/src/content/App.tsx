import { useCallback, useState } from 'react'

import {
  ClickRipple,
  Cursor,
  cursorModeWith,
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
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import type { VoiceState } from '@/services/voice'

import { CaptionNote } from './panels/CaptionNote'
import { CursorNotes } from './panels/CursorNotes'
import { BoxHost } from './panels/BoxHost'
import { TargetRingView } from './panels/TargetRingView'
import { ErrandsLayer } from './panels/errands/ErrandsLayer'
import { useBoxState } from './panels/useBoxState'

const CURSOR_COLOR = 'var(--bui-primary)'

type ElementActions = ReturnType<typeof useElementActions>

function handlersFor(element: ElementActions): ActionHandlers {
  return {
    onPointToElement: element.pointToElement,
    onScrollToElement: element.scrollToElement,
    onClickElement: element.clickElement,
    onFillElement: element.fillElement,
  }
}

export function App() {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, isDrawing, moveTo, trace } = useCursorTarget(x, y)
  usePageMapShortcut()
  const elementActions = useElementActions(moveTo)
  const { ripple, cursorPressed, isAnticipating } = elementActions
  const isGestureHeld = useGestureShortcut()
  const isGestureActive = isGestureHeld && voiceState === 'listening'
  const isBuiQuiet = voiceState === 'idle' && !isAwaitingSpeech && !isSpeaking
  useGestureSketch(x, y, isMouseVisible && isGestureActive, isBuiQuiet)
  const gesturesRef = useGestureCapture(x, y, isGestureActive, voiceState === 'listening')

  const conversation = useBuiConversation({
    actions: handlersFor(elementActions),
    onTraceCursor: trace,
    onVoiceStateChange: setVoiceState,
    onAwaitingSpeechChange: setIsAwaitingSpeech,
    onSpeakingChange: setIsSpeaking,
    onAudioErrorChange: setHasAudioError,
    gesturesRef,
  })
  const box = useBoxState()
  const cursorPoint = useCallback(
    () => ({ x: targetX.get(), y: targetY.get() }),
    [targetX, targetY],
  )
  useSpaceKey({ onDoubleTap: box.toggle })
  useDevPanelBridge({ ask: conversation.askFromPanel, openPanel: conversation.panel.open })

  const cursorMode = cursorModeWith(conversation.fastCursorLook, {
    listening: voiceState === 'listening',
    drawing: isDrawing,
    speaking: isSpeaking,
    waiting: isAwaitingSpeech,
    signedOut: conversation.isUnauthenticated,
  })

  return (
    <>
      <Cursor
        color={CURSOR_COLOR}
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding || cursorMode !== 'pointer'}
        pressed={cursorPressed}
        anticipating={isAnticipating}
        mode={cursorMode}
        hasAudioError={hasAudioError}
      />
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} color={CURSOR_COLOR} />}
      <CursorNotes x={targetX} y={targetY} />
      <TargetRingView />
      {!box.open && <ErrandsLayer onOpen={() => box.show('errands')} />}
      <CaptionNote x={targetX} y={targetY} />
      <BoxHost conversation={conversation} box={box} cursor={cursorPoint} />
    </>
  )
}
