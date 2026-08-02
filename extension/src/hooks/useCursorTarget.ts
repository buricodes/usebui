import { useEffect, useRef, useState } from 'react'
import { animate, useMotionValue } from 'motion/react'
import type { MotionValue } from 'motion/react'

import { pushDebugLogs } from '@/lib/debugLog'
import { CURSOR_GLIDE_DURATION_MS } from '@/lib/timing'

const FOLLOW_OFFSET_X = 20
const FOLLOW_OFFSET_Y = 20
const RESUME_FOLLOW_THRESHOLD_PX = 32

const GLIDE_DURATION = CURSOR_GLIDE_DURATION_MS / 1000

type GlideControls = {
  stop: () => void
}

export function useCursorTarget(
  mouseX: MotionValue<number>,
  mouseY: MotionValue<number>,
  isThinking: boolean,
) {
  const targetX = useMotionValue(0)
  const targetY = useMotionValue(0)
  const [isGliding, setIsGliding] = useState(false)
  const activeGlide = useRef<GlideControls[]>([])
  const isFollowingMouse = useRef(true)
  const parkedAt = useRef<{ x: number; y: number } | null>(null)

  function stopGlide() {
    activeGlide.current.forEach((controls) => controls.stop())
    activeGlide.current = []
    setIsGliding(false)
  }

  useEffect(() => {
    function syncFromMouse() {
      if (isThinking) return

      if (!isFollowingMouse.current) {
        const parked = parkedAt.current
        const movedDistance = parked
          ? Math.hypot(mouseX.get() - parked.x, mouseY.get() - parked.y)
          : Infinity
        if (movedDistance < RESUME_FOLLOW_THRESHOLD_PX) return
        isFollowingMouse.current = true
        pushDebugLogs(['[cursor] resumed following mouse (moved past parked threshold)'])
      }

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
  }, [mouseX, mouseY, targetX, targetY, isThinking])

  function moveTo(x: number, y: number) {
    pushDebugLogs([`[cursor] moveTo ${JSON.stringify({ x, y })}`])
    stopGlide()
    isFollowingMouse.current = false
    parkedAt.current = { x: mouseX.get(), y: mouseY.get() }
    setIsGliding(true)
    activeGlide.current = [
      animate(targetX, x, { duration: GLIDE_DURATION, ease: 'easeInOut' }),
      animate(targetY, y, { duration: GLIDE_DURATION, ease: 'easeInOut' }),
    ]
  }

  return { targetX, targetY, isGliding: isGliding || isThinking, moveTo }
}
