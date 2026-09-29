import { useEffect, useRef } from 'react'
import { useMotionValue, useSpring } from 'motion/react'
import type { MotionValue } from 'motion/react'

const CURSOR_GAP = 22
const EDGE_MARGIN = 8
const FOLLOW_SPRING = { stiffness: 300, damping: 20, mass: 0.5 }

export function useCursorAnchor(
  x: MotionValue<number>,
  y: MotionValue<number>,
  width: number,
  prefer: 'below' | 'above' = 'below',
) {
  const ref = useRef<HTMLDivElement>(null)
  const followX = useSpring(x, FOLLOW_SPRING)
  const followY = useSpring(y, FOLLOW_SPRING)
  const left = useMotionValue(x.get() + CURSOR_GAP)
  const top = useMotionValue(y.get() + CURSOR_GAP)

  useEffect(() => {
    function place() {
      const height = ref.current?.offsetHeight ?? 240
      const cursorX = followX.get()
      const cursorY = followY.get()
      const right = cursorX + CURSOR_GAP
      const nextLeft =
        right + width + EDGE_MARGIN > window.innerWidth ? cursorX - CURSOR_GAP - width : right
      const below = cursorY + CURSOR_GAP
      const above = cursorY - CURSOR_GAP - height
      const fitsBelow = below + height + EDGE_MARGIN <= window.innerHeight
      const fitsAbove = above >= EDGE_MARGIN
      const nextTop = prefer === 'above' ? (fitsAbove ? above : below) : fitsBelow ? below : above
      left.set(Math.max(EDGE_MARGIN, nextLeft))
      top.set(Math.max(EDGE_MARGIN, nextTop))
    }
    place()
    const stopX = followX.on('change', place)
    const stopY = followY.on('change', place)
    return () => {
      stopX()
      stopY()
    }
  }, [followX, followY, left, top, width, prefer])

  return { ref, left, top }
}
