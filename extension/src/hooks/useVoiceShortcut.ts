import { useEffect, useRef } from 'react'

type UseVoiceShortcutOptions = {
  onTrigger: () => void
}

const IS_MAC = navigator.platform.toLowerCase().includes('mac')

function isShortcut(event: KeyboardEvent): boolean {
  if (event.code !== 'Space') return false
  return IS_MAC ? event.altKey : event.ctrlKey && event.shiftKey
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
