import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'

import { buildBuiFontFaceCss } from './buiFonts'

export function mountApp(children: ReactNode) {
  const fontStyle = document.createElement('style')
  fontStyle.textContent = buildBuiFontFaceCss()
  document.head.appendChild(fontStyle)

  createRoot(document.getElementById('root')!).render(<StrictMode>{children}</StrictMode>)
}
