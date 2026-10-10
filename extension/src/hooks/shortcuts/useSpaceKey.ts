import { useEffect, useRef, useState } from 'react'

import { isBuiElement, isEditableTarget } from '@/browser/dom'

import { HOLD_MS, spaceTaps } from './spaceTaps'

const TAP_SCROLL_SHARE = 0.85
const SPACE_ACTIVATED_SELECTOR =
  'button, a[href], [role="button"], [role="checkbox"], [role="menuitem"], [role="option"], [role="tab"]'
const MEDIA_SELECTOR = 'video, audio'

type SpaceKeyOptions = { hold: boolean; onDoubleTap: () => void }

function holdsMedia(target: HTMLElement): boolean {
  if (target.closest(MEDIA_SELECTOR)) return true
  return target !== document.body && target.querySelector(MEDIA_SELECTOR) !== null
}

function mediaPlaying(): boolean {
  return Array.from(document.querySelectorAll<HTMLMediaElement>(MEDIA_SELECTOR)).some(
    (media) => !media.paused,
  )
}

function isPlainTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return true
  if (isBuiElement(target) || isEditableTarget(target)) return false
  return !target.closest(SPACE_ACTIVATED_SELECTOR) && !holdsMedia(target)
}

function isSpace(event: KeyboardEvent): boolean {
  return event.code === 'Space' && !event.metaKey && !event.ctrlKey && !event.altKey
}

export function useSpaceKey({ hold, onDoubleTap }: SpaceKeyOptions): boolean {
  const [held, setHeld] = useState(false)
  const latest = useRef(onDoubleTap)
  useEffect(() => {
    latest.current = onDoubleTap
  })

  useEffect(() => {
    const taps = spaceTaps()
    let timer: ReturnType<typeof setTimeout> | undefined

    function onKeyDown(event: KeyboardEvent) {
      if (!isSpace(event) || !isPlainTarget(event.target)) return
      if (mediaPlaying()) return taps.reset()
      const step = taps.down(performance.now(), window.scrollY)
      if (step.kind === 'double') {
        event.preventDefault()
        window.scrollTo({ top: step.scrollBack, behavior: 'smooth' })
        latest.current()
        return
      }
      if (!hold) return
      event.preventDefault()
      if (step.kind === 'press') timer = setTimeout(() => setHeld(true), HOLD_MS)
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.code !== 'Space') return
      clearTimeout(timer)
      const result = taps.up(performance.now())
      if (hold && result === 'tap') {
        const direction = event.shiftKey ? -1 : 1
        window.scrollBy({
          top: direction * Math.round(window.innerHeight * TAP_SCROLL_SHARE),
          behavior: 'smooth',
        })
      }
      setHeld(false)
    }

    function onBlur() {
      clearTimeout(timer)
      taps.reset()
      setHeld(false)
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [hold])

  return held
}
