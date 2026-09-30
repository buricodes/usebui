import { useEffect, useRef, useState } from 'react'
import { animate, useMotionValue } from 'motion/react'
import type { MotionValue } from 'motion/react'

import { PEN_EASE } from '@/annotation/Annotator'
import type { PenPoint } from '@/annotation/Annotator'
import { pushDebugLogs } from '@/lib/debugLog'
import { glideDurationMs } from '@/lib/timing'

const FOLLOW_OFFSET_X = 20
const FOLLOW_OFFSET_Y = 20
const RESUME_FOLLOW_THRESHOLD_PX = 32

const DRAWING_HOLD_MS = 350
const PEN_TIP_OFFSET_X = 6
const PEN_TIP_OFFSET_Y = 4

type GlideControls = {
  stop: () => void
}

export function useCursorTarget(mouseX: MotionValue<number>, mouseY: MotionValue<number>) {
  const targetX = useMotionValue(0)
  const targetY = useMotionValue(0)
  const [isGliding, setIsGliding] = useState(false)
  const [isDrawing, setIsDrawing] = useState(false)
  const drawingTimer = useRef<number | undefined>(undefined)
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
  }, [mouseX, mouseY, targetX, targetY])

  function park() {
    stopGlide()
    isFollowingMouse.current = false
    parkedAt.current = { x: mouseX.get(), y: mouseY.get() }
    setIsGliding(true)
  }

  function moveTo(x: number, y: number): number {
    const durationMs = glideDurationMs(Math.hypot(x - targetX.get(), y - targetY.get()))
    pushDebugLogs([`[cursor] moveTo ${JSON.stringify({ x, y, durationMs })}`])
    park()
    activeGlide.current = [
      animate(targetX, x, { duration: durationMs / 1000, ease: 'easeInOut' }),
      animate(targetY, y, { duration: durationMs / 1000, ease: 'easeInOut' }),
    ]
    return durationMs
  }

  function trace(points: PenPoint[], durationMs: number, linear = false) {
    const last = points.length - 1
    if (last < 0) return
    park()
    setIsDrawing(true)
    activeGlide.current = [
      animate(0, 1, {
        duration: durationMs / 1000,
        ease: linear ? 'linear' : PEN_EASE,
        onUpdate: (progress) => {
          const position = progress * last
          const index = Math.min(Math.floor(position), last)
          const from = points[index]!
          const to = points[Math.min(index + 1, last)]!
          const t = position - index
          targetX.set(from.x + (to.x - from.x) * t - PEN_TIP_OFFSET_X)
          targetY.set(from.y + (to.y - from.y) * t - PEN_TIP_OFFSET_Y)
        },
      }),
    ]
    window.clearTimeout(drawingTimer.current)
    drawingTimer.current = window.setTimeout(
      () => setIsDrawing(false),
      durationMs + DRAWING_HOLD_MS,
    )
  }

  return { targetX, targetY, isGliding, isDrawing, moveTo, trace }
}
