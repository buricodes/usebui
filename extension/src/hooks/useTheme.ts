import { useCallback, useEffect, useState } from 'react'

import { DOCK_HOST_ID } from '@/const/dom'

const STORAGE_KEY = 'bui-theme'

export type Theme = 'light' | 'dark'

function applyTheme(theme: Theme) {
  document.getElementById(DOCK_HOST_ID)?.setAttribute('data-theme', theme)
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(systemTheme)

  useEffect(() => {
    chrome.storage.local.get(STORAGE_KEY).then((result) => {
      const stored = result[STORAGE_KEY]
      if (stored === 'light' || stored === 'dark') setTheme(stored)
    })
  }, [])

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const toggleTheme = useCallback(() => {
    setTheme((current) => {
      const next: Theme = current === 'dark' ? 'light' : 'dark'
      chrome.storage.local.set({ [STORAGE_KEY]: next })
      return next
    })
  }, [])

  return { theme, toggleTheme }
}
