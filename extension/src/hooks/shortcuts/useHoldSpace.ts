import { useEffect, useState } from 'react'

const HOLD_MS = 250
const TAP_SCROLL_SHARE = 0.85
const TYPING_SELECTOR =
  'input, textarea, select, button, a[href], [contenteditable="true"], [role="button"], [role="textbox"], [role="checkbox"], [role="menuitem"], [role="option"], [role="tab"]'

function isPlainTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return true
  if (target.isContentEditable) return false
  return !target.closest(TYPING_SELECTOR)
}

export function useHoldSpace(): boolean {
  const [held, setHeld] = useState(false)

  useEffect(() => {
    let pressedAt: number | null = null
    let timer: ReturnType<typeof setTimeout> | null = null

    function clear() {
      if (timer) clearTimeout(timer)
      timer = null
      pressedAt = null
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.metaKey || event.ctrlKey || event.altKey) return
      if (!isPlainTarget(event.target)) return
      event.preventDefault()
      if (event.repeat || pressedAt !== null) return
      pressedAt = performance.now()
      timer = setTimeout(() => setHeld(true), HOLD_MS)
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== 'Space' || pressedAt === null) return
      const heldFor = performance.now() - pressedAt
      clear()
      event.preventDefault()
      if (heldFor < HOLD_MS) {
        const direction = event.shiftKey ? -1 : 1
        window.scrollBy({
          top: direction * Math.round(window.innerHeight * TAP_SCROLL_SHARE),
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
