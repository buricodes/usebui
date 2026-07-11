import { StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'

import '@/styles/globals.css'

export function mountApp(children: ReactNode) {
  createRoot(document.getElementById('root')!).render(<StrictMode>{children}</StrictMode>)
}
