import { useCallback, useEffect, useRef, useState } from 'react'

const DOCK_HOST_ID = 'bui-dock-host'
const MIN_DRAG_DISTANCE = 8

type Rect = { left: number; top: number; width: number; height: number }
type CachedCandidate = { element: HTMLElement; rect: DOMRect }

function rectsIntersect(a: DOMRect, b: Rect): boolean {
  const bRight = b.left + b.width
  const bBottom = b.top + b.height
  return !(a.right < b.left || a.left > bRight || a.bottom < b.top || a.top > bBottom)
}

function isInsideBuiUI(target: EventTarget | null): boolean {
  return target instanceof Element && target.id === DOCK_HOST_ID
}

function closestCommonAncestor(elements: HTMLElement[]): HTMLElement | null {
  const [first, ...rest] = elements
  let ancestor: HTMLElement | null = first ?? null

  for (const element of rest) {
    while (ancestor && !ancestor.contains(element)) {
      ancestor = ancestor.parentElement
    }
  }

  return ancestor
}

function collectLeafCandidates(): CachedCandidate[] {
  const candidates: CachedCandidate[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
  let node = walker.nextNode() as HTMLElement | null
  while (node) {
    const isLeaf = node.children.length === 0
    const hasContent = node.tagName === 'IMG' || Boolean(node.textContent?.trim())
    if (isLeaf && hasContent) {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) candidates.push({ element: node, rect })
    }
    node = walker.nextNode() as HTMLElement | null
  }
  return candidates
}

type Selection = { rect: Rect; text: string; html: string }

export function useMarqueeSelection() {
  const [marqueeRect, setMarqueeRect] = useState<Rect | null>(null)
  const [selection, setSelection] = useState<Selection | null>(null)
  const startPoint = useRef<{ x: number; y: number } | null>(null)
  const candidatesRef = useRef<CachedCandidate[]>([])
  const pendingSelectionRef = useRef<Selection | null>(null)
  const rafRef = useRef<number | null>(null)
  const pendingEventRef = useRef<MouseEvent | null>(null)

  const clearSelection = useCallback(() => {
    pendingSelectionRef.current = null
    setSelection(null)
  }, [])

  useEffect(() => {
    function collectSelection(rect: Rect): Selection | null {
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      const texts: string[] = []
      const elements: HTMLElement[] = []

      candidatesRef.current.forEach(({ element, rect: elementRect }) => {
        if (!rectsIntersect(elementRect, rect)) return
        left = Math.min(left, elementRect.left)
        top = Math.min(top, elementRect.top)
        right = Math.max(right, elementRect.right)
        bottom = Math.max(bottom, elementRect.bottom)
        const text = element.textContent?.trim()
        if (text) texts.push(text)
        elements.push(element)
      })

      if (left > right) return null
      const ancestor = closestCommonAncestor(elements)
      return {
        rect: { left, top, width: right - left, height: bottom - top },
        text: texts.join(' '),
        html: ancestor?.outerHTML ?? '',
      }
    }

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
      pendingSelectionRef.current = collectSelection(rect)
    }

    function handleMouseDown(event: MouseEvent) {
      if (event.button !== 0 || isInsideBuiUI(event.target)) return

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

    window.addEventListener('mousedown', handleMouseDown, { capture: true })
    window.addEventListener('mousemove', handleMouseMove, { capture: true })
    window.addEventListener('mouseup', handleMouseUp, { capture: true })

    return () => {
      window.removeEventListener('mousedown', handleMouseDown, { capture: true })
      window.removeEventListener('mousemove', handleMouseMove, { capture: true })
      window.removeEventListener('mouseup', handleMouseUp, { capture: true })
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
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
