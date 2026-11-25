import { useEffect, useRef } from 'react'

import { isBuiElement, isEditableTarget } from '@/browser/dom'

import { spaceTaps } from './spaceTaps'

const SPACE_ACTIVATED_SELECTOR =
  'button, a[href], [role="button"], [role="checkbox"], [role="menuitem"], [role="option"], [role="tab"]'
const MEDIA_SELECTOR = 'video, audio'

type SpaceKeyOptions = { onDoubleTap: () => void }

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

export function useSpaceKey({ onDoubleTap }: SpaceKeyOptions): void {
  const latest = useRef(onDoubleTap)
  useEffect(() => {
    latest.current = onDoubleTap
  })

  useEffect(() => {
    const taps = spaceTaps()

    function onKeyDown(event: KeyboardEvent) {
      if (!isSpace(event) || !isPlainTarget(event.target)) return
      if (mediaPlaying()) return taps.reset()
      const step = taps.down(performance.now(), window.scrollY)
      if (step.kind === 'double') {
        event.preventDefault()
        window.scrollTo({ top: step.scrollBack, behavior: 'smooth' })
        latest.current()
      }
    }

    function onKeyUp(event: KeyboardEvent) {
      if (event.code === 'Space') taps.up(performance.now())
    }

    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', taps.reset)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', taps.reset)
    }
  }, [])
}
