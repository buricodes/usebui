import { useState } from 'react'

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
    setTab,
    toggle: () => setOpen((was) => !was),
    show: (next) => {
      setTab(next)
      setOpen(true)
    },
    close: () => setOpen(false),
  }
}
