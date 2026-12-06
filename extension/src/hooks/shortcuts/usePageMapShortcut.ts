import { useEffect } from 'react'

import { startPageMapOverlay, stopPageMapOverlay } from '@/devtools/pageMapOverlay'
import { IS_DEVELOPMENT } from '@/lib/env'

function isShortcut(event: KeyboardEvent): boolean {
  if (event.altKey || event.metaKey) return false
  return (event.key === 'Shift' && event.ctrlKey) || (event.key === 'Control' && event.shiftKey)
}

export function usePageMapShortcut() {
  useEffect(() => {
    if (!IS_DEVELOPMENT) return
    let isOn = false

    function handleKeyDown(event: KeyboardEvent) {
      if (event.repeat || !isShortcut(event)) return
      isOn = !isOn
      if (isOn) startPageMapOverlay()
      else stopPageMapOverlay()
    }

    window.addEventListener('keydown', handleKeyDown, { capture: true })
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true })
      stopPageMapOverlay()
    }
  }, [])
}
