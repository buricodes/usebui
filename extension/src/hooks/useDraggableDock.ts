import { useRef, useState } from 'react'
import { useDragControls } from 'motion/react'
import type { PointerEvent as ReactPointerEvent } from 'react'

export function useDraggableDock() {
  const [isLocked, setIsLocked] = useState(true)
  const dragConstraintsRef = useRef<HTMLDivElement>(null)
  const dragControls = useDragControls()

  function toggleLock() {
    setIsLocked((locked) => !locked)
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (isLocked) return
    if ((event.target as HTMLElement).closest('button, input')) return
    dragControls.start(event)
  }

  return { isLocked, toggleLock, dragConstraintsRef, dragControls, handlePointerDown }
}
