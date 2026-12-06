import { useState } from 'react'

import { track } from '@/services/analytics/track'
import type { BoxTab } from '@/workspace/box/boxText'

export type BoxState = {
  open: boolean
  tab: BoxTab
  setTab: (tab: BoxTab) => void
  toggle: () => void
  show: (tab: BoxTab) => void
  close: () => void
}

export function useBoxState(): BoxState {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<BoxTab>('home')
  return {
    open,
    tab,
    setTab: (next) => {
      track('box_tab_viewed', { tab: next })
      setTab(next)
    },
    toggle: () => {
      track(open ? 'box_closed' : 'box_opened', { how: 'keys', tab })
      setOpen(!open)
    },
    show: (next) => {
      if (!open) track('box_opened', { how: 'bui', tab: next })
      setTab(next)
      setOpen(true)
    },
    close: () => {
      if (open) track('box_closed', { how: 'close', tab })
      setOpen(false)
    },
  }
}
