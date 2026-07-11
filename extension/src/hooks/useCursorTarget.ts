import { useEffect, useRef, useState } from 'react'
import { animate, useMotionValue } from 'motion/react'
import type { MotionValue } from 'motion/react'

import { CURSOR_GLIDE_DURATION_MS } from '@/lib/timing'

const FOLLOW_OFFSET_X = 20
const FOLLOW_OFFSET_Y = 20

const GLIDE_DURATION = CURSOR_GLIDE_DURATION_MS / 1000

type GlideControls = {
  stop: () => void
}

export function useCursorTarget(mouseX: MotionValue<number>, mouseY: MotionValue<number>) {
  const targetX = useMotionValue(0)
  const targetY = useMotionValue(0)
  const [isGliding, setIsGliding] = useState(false)
  const activeGlide = useRef<GlideControls[]>([])

  function stopGlide() {
    activeGlide.current.forEach((controls) => controls.stop())
    activeGlide.current = []
    setIsGliding(false)
  }

  useEffect(() => {
    function syncFromMouse() {
      stopGlide()
      targetX.set(mouseX.get() + FOLLOW_OFFSET_X)
      targetY.set(mouseY.get() + FOLLOW_OFFSET_Y)
    }

    const unsubscribeX = mouseX.on('change', syncFromMouse)
    const unsubscribeY = mouseY.on('change', syncFromMouse)
    return () => {
      unsubscribeX()
      unsubscribeY()
      stopGlide()
    }
  }, [mouseX, mouseY, targetX, targetY])

  function moveTo(x: number, y: number) {
    stopGlide()
    setIsGliding(true)
    activeGlide.current = [
      animate(targetX, x, { duration: GLIDE_DURATION, ease: 'easeInOut' }),
      animate(targetY, y, { duration: GLIDE_DURATION, ease: 'easeInOut' }),
    ]
  }

  return { targetX, targetY, isGliding, moveTo }
}
