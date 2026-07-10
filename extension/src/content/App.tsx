import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useMousePosition } from '@/hooks/useMousePosition'
import { usePointToElement } from '@/hooks/usePointToElement'

import { Cursor } from './Cursor'
import { FloatingDock } from './FloatingDock'
import { Highlight } from './Highlight'

export function App() {
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, moveTo } = useCursorTarget(x, y)
  const { highlightRect, pointToElement } = usePointToElement(moveTo)

  return (
    <>
      <Cursor
        color="var(--bui-primary)"
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding}
      />
      {highlightRect && <Highlight rect={highlightRect} />}
      <FloatingDock onPointToElement={pointToElement} />
    </>
  )
}
