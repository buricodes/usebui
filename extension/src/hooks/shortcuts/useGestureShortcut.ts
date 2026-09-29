import { useEffect, useRef, useState } from 'react'

function isRealModifierPress(event: KeyboardEvent): boolean {
  return !event.getModifierState('AltGraph')
}

export function useGestureShortcut(): boolean {
  const [isHeld, setIsHeld] = useState(false)
  const ctrlDown = useRef(false)
  const altDown = useRef(false)

  useEffect(() => {
    function update() {
      setIsHeld(ctrlDown.current && altDown.current)
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (!isRealModifierPress(event)) return
      if (event.key === 'Control') ctrlDown.current = true
      if (event.key === 'Alt') altDown.current = true
      update()
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (event.key === 'Control') ctrlDown.current = false
      if (event.key === 'Alt') altDown.current = false
      update()
    }

    function releaseAll() {
      ctrlDown.current = false
      altDown.current = false
      update()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    window.addEventListener('keyup', handleKeyUp, { capture: true })
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      window.removeEventListener('keyup', handleKeyUp, { capture: true })
      window.removeEventListener('blur', releaseAll)
    }
  }, [])

  return isHeld
}
