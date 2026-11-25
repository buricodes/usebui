import { useEffect, useState } from 'react'

import { glanceCards, type TaskCard } from '@/execution/fast/taskCards'

import { useCaptionNote } from '../useCaptionNote'
import { glanceNoteText } from './errandNotes'

const REST_MS = 700

type Spot = { x: number; y: number }

function useRestingSpot(active: boolean): Spot | null {
  const [spot, setSpot] = useState<Spot | null>(null)
  useEffect(() => {
    if (!active) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const moved = (event: MouseEvent) => {
      setSpot(null)
      clearTimeout(timer)
      const next = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => setSpot(next), REST_MS)
    }
    window.addEventListener('mousemove', moved, { passive: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('mousemove', moved)
      setSpot(null)
    }
  }, [active])
  return spot
}

export function CursorGlance({ cards }: { cards: TaskCard[] }) {
  const running = glanceCards(cards)
  const resting = useRestingSpot(running.length > 0) !== null
  useCaptionNote(resting && running.length > 0 ? glanceNoteText(running) : null)
  return null
}
