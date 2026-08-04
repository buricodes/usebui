import { useEffect, useRef } from 'react'

type UseVoiceShortcutOptions = {
  onTrigger: () => void
}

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
