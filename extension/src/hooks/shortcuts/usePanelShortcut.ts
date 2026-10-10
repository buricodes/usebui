import { useEffect, useRef } from 'react'

import { listen } from '@/messaging'
import { BUI_TOGGLE_PANEL_MESSAGE } from '@/services/panel/protocol'

export function usePanelShortcut(onToggle: () => void) {
  const latest = useRef(onToggle)
  useEffect(() => {
    latest.current = onToggle
  })

  useEffect(
    () =>
      listen(BUI_TOGGLE_PANEL_MESSAGE, () => {
        latest.current()
        return undefined
      }),
    [],
  )
}
