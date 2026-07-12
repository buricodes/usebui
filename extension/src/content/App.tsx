import { useState } from 'react'

import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useElementActions } from '@/hooks/useElementActions'
import { useMousePosition } from '@/hooks/useMousePosition'

import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import { FloatingDock } from './FloatingDock'
import { Highlight } from './Highlight'

export function App() {
  const [isThinking, setIsThinking] = useState(false)
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, moveTo } = useCursorTarget(x, y, isThinking)
  const {
    highlightRect,
    ripple,
    cursorPressed,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    autofillFields,
  } = useElementActions(moveTo)

  return (
    <>
      <Cursor
        color="var(--bui-primary)"
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding}
        pressed={cursorPressed}
      />
      {highlightRect && <Highlight rect={highlightRect} />}
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} />}
      <FloatingDock
        onPointToElement={pointToElement}
        onScrollToElement={scrollToElement}
        onClickElement={clickElement}
        onFillElement={fillElement}
        onAutofillFields={autofillFields}
        onThinkingChange={setIsThinking}
      />
    </>
  )
}
