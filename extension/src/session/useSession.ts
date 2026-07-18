import { useState } from 'react'

import type { LastInteraction } from './lastInteraction'

export function useSession() {
  const [lastInteraction, setLastInteraction] = useState<LastInteraction | undefined>(undefined)

  function recordInteraction(interaction: LastInteraction) {
    setLastInteraction(interaction)
  }

  function clearInteraction() {
    setLastInteraction(undefined)
  }

  return { lastInteraction, recordInteraction, clearInteraction }
}
