import { useEffect, useState } from 'react'

import type { TaskCard } from '@/execution/fast/taskCards'
import { listen } from '@/messaging'
import { requestCards } from '@/services/act/actClient'
import { BUI_ACT_CARDS_MESSAGE } from '@/services/act/protocol'

export function useTaskCards(): TaskCard[] {
  const [cards, setCards] = useState<TaskCard[]>([])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void requestCards().then(setCards)
    }
    refresh()
    const stop = listen(BUI_ACT_CARDS_MESSAGE, (message) => {
      setCards(message.cards)
      return undefined
    })
    document.addEventListener('visibilitychange', refresh)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return cards
}
