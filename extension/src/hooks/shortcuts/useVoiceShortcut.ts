import { useEffect, useRef } from 'react'

type UseVoiceShortcutOptions = {
  onTrigger: () => void
}

const ON_MAC = /mac/i.test(navigator.platform)

export const VOICE_SHORTCUT_WORDS = ON_MAC ? 'Command and Control' : 'the Windows key and Control'

export const VOICE_SHORTCUT_KEYS = ON_MAC ? ['⌘', '⌃'] : ['Win', 'Ctrl']

function isShortcut(event: KeyboardEvent): boolean {
  return event.key === 'Control' && event.metaKey
}

export function useVoiceShortcut({ onTrigger }: UseVoiceShortcutOptions) {
  const onTriggerRef = useRef(onTrigger)

  useEffect(() => {
    onTriggerRef.current = onTrigger
  }, [onTrigger])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.repeat || !isShortcut(event)) return
      event.preventDefault()
      onTriggerRef.current()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true })
  }, [])
}
