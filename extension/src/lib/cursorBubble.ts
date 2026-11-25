import { useSyncExternalStore } from 'react'

export type Bubble = { id: string; text: string }

const MIN_SHOWN_MS = 1200

let current: Bubble | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function publish(bubble: Bubble | null) {
  current = bubble
  listeners.forEach((listener) => listener())
}

export function showBubble(text: string, ms: number): string {
  const trimmed = text.trim()
  if (!trimmed) return ''
  clearTimeout(timer)
  const bubble = { id: crypto.randomUUID(), text: trimmed }
  publish(bubble)
  timer = setTimeout(
    () => {
      if (current?.id === bubble.id) publish(null)
    },
    Math.max(ms, MIN_SHOWN_MS),
  )
  return bubble.id
}

export function clearBubbleById(id: string): void {
  if (current?.id !== id) return
  clearTimeout(timer)
  publish(null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useCursorBubble(): Bubble | null {
  return useSyncExternalStore(subscribe, () => current)
}
