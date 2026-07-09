import { useMousePosition } from '@/hooks/useMousePosition'

import { Cursor } from './Cursor'
import { FloatingDock } from './FloatingDock'

export function App() {
  const { x, y, isVisible } = useMousePosition()

  return (
    <>
      <Cursor color="var(--bui-primary)" x={x} y={y} visible={isVisible} />
      <FloatingDock />
    </>
  )
}
