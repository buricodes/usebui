import { useEffect, useRef } from 'react'

type UseVoiceShortcutOptions = {
  onPress: () => void
  onRelease: () => void
}

const ON_MAC = /mac/i.test(navigator.platform)

export const VOICE_SHORTCUT_WORDS = ON_MAC ? 'Command and Control' : 'the Windows key and Control'

export const VOICE_SHORTCUT_KEYS = ON_MAC ? ['⌘', '⌃'] : ['Win', 'Ctrl']

function isShortcut(event: KeyboardEvent): boolean {
  return (event.key === 'Control' && event.metaKey) || (event.key === 'Meta' && event.ctrlKey)
}

function isShortcutKey(event: KeyboardEvent): boolean {
  return event.key === 'Control' || event.key === 'Meta'
}

export function useVoiceShortcut(options: UseVoiceShortcutOptions) {
  const latest = useRef(options)

  useEffect(() => {
    latest.current = options
  })

  useEffect(() => {
    let held = false

    function release() {
      if (!held) return
      held = false
      latest.current.onRelease()
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.repeat || held || !isShortcut(event)) return
      event.preventDefault()
      held = true
      latest.current.onPress()
    }

    function handleKeyUp(event: KeyboardEvent) {
      if (isShortcutKey(event)) release()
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
}
