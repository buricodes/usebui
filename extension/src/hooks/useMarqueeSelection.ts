import { useCallback, useEffect, useRef, useState } from 'react'

import { isInsideBuiUI } from '@/lib/buiHost'
import { collectLeafCandidates, collectSelection } from '@/browser/actions/domSelection'
import type { DragSelection, Rect } from '@/browser/actions/domSelection'

const MIN_DRAG_DISTANCE = 8

export function useMarqueeSelection() {
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null)
  const [selection, setSelection] = useState<DragSelection | null>(null)
  const startPoint = useRef<{ x: number; y: number } | null>(null)
  const candidatesRef = useRef<ReturnType<typeof collectLeafCandidates>>([])
  const pendingSelectionRef = useRef<DragSelection | null>(null)
  const rafRef = useRef<number | null>(null)
  const pendingEventRef = useRef<MouseEvent | null>(null)
  const isArmedRef = useRef(false)

  const clearSelection = useCallback(() => {
    pendingSelectionRef.current = null
    setSelection(null)
  }, [])

  useEffect(() => {
    function processFrame() {
      rafRef.current = null
      const event = pendingEventRef.current
      if (!event || !startPoint.current) return

      const { x, y } = startPoint.current
      const rect: Rect = {
        left: Math.min(x, event.clientX),
        top: Math.min(y, event.clientY),
        width: Math.abs(event.clientX - x),
        height: Math.abs(event.clientY - y),
      }
      setMarqueeRect(rect)
      pendingSelectionRef.current = collectSelection(candidatesRef.current, rect)
    }

    function handleDoubleClick(event: MouseEvent) {
      if (isInsideBuiUI(event.target)) return
      event.preventDefault()
      isArmedRef.current = true
      document.documentElement.style.cursor = 'crosshair'
    }

    function handleMouseDown(event: MouseEvent) {
      if (event.button !== 0 || isInsideBuiUI(event.target) || !isArmedRef.current) return

      isArmedRef.current = false
      startPoint.current = { x: event.clientX, y: event.clientY }
      candidatesRef.current = collectLeafCandidates()
      clearSelection()
      document.documentElement.style.cursor = 'crosshair'
      setMarqueeRect({ left: event.clientX, top: event.clientY, width: 0, height: 0 })
    }

    function handleMouseMove(event: MouseEvent) {
      if (!startPoint.current) return
      pendingEventRef.current = event
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(processFrame)
    }

    function handleMouseUp(event: MouseEvent) {
      const start = startPoint.current
      startPoint.current = null
      setMarqueeRect(null)
      document.documentElement.style.cursor = ''
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }

      if (!start) return

      const dragDistance = Math.hypot(event.clientX - start.x, event.clientY - start.y)
      if (dragDistance < MIN_DRAG_DISTANCE) {
        clearSelection()
        return
      }

      setSelection(pendingSelectionRef.current)
    }

    window.addEventListener('dblclick', handleDoubleClick, { capture: true })
    window.addEventListener('mousedown', handleMouseDown, { capture: true })
    window.addEventListener('mousemove', handleMouseMove, { capture: true })
    window.addEventListener('mouseup', handleMouseUp, { capture: true })

    return () => {
      window.removeEventListener('dblclick', handleDoubleClick, { capture: true })
      window.removeEventListener('mousedown', handleMouseDown, { capture: true })
      window.removeEventListener('mousemove', handleMouseMove, { capture: true })
      window.removeEventListener('mouseup', handleMouseUp, { capture: true })
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      isArmedRef.current = false
      document.documentElement.style.cursor = ''
    }
  }, [clearSelection])

  return {
    marqueeRect,
    selectionRect: selection?.rect ?? null,
    selectionText: selection?.text ?? '',
    selectionHtml: selection?.html ?? '',
    clearSelection,
  }
}
