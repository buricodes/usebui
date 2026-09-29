import { useEffect, useRef, useState } from 'react'

const HOLD_MS = 250
const TYPING_SELECTOR =
  'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"], [role="checkbox"], [role="menuitem"], [role="option"], [role="tab"]'

function isPlainTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return true
  if (target.isContentEditable) return false
  return !target.closest(TYPING_SELECTOR)
}

export function useHoldSpace(): boolean {
  const [held, setHeld] = useState(false)
  const pressedAt = useRef<number | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function clear() {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      pressedAt.current = null
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey) return
      if (!isPlainTarget(event.target)) return
      event.preventDefault()
      if (event.repeat || pressedAt.current !== null) return
      pressedAt.current = performance.now()
      timer.current = setTimeout(() => setHeld(true), HOLD_MS)
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== 'Space' || pressedAt.current === null) return
      const heldFor = performance.now() - pressedAt.current
      clear()
      event.preventDefault()
      if (heldFor < HOLD_MS) {
        const direction = event.shiftKey ? -1 : 1
        window.scrollBy({
          top: direction * Math.round(window.innerHeight * 0.85),
          behavior: 'smooth',
        })
      }
      setHeld(false)
    }

    function onBlur() {
      clear()
      setHeld(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      clear()
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [])

  return held
}
