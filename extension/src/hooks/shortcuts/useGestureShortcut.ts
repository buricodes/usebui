import { useEffect, useState } from 'react'

import { isEditableTarget } from '@/browser/dom'

export function useGestureShortcut(): boolean {
  const [isHeld, setIsHeld] = useState(false)

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Shift' || event.repeat) return
      if (isEditableTarget(event.composedPath()[0] ?? event.target)) return
      setIsHeld(true)
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.key === 'Shift') setIsHeld(false)
    }

    function release() {
      setIsHeld(false)
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    window.addEventListener('keyup', handleKeyUp, { capture: true })
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      window.removeEventListener('keyup', handleKeyUp, { capture: true })
      window.removeEventListener('blur', release)
    }
  }, [])

  return isHeld
}
