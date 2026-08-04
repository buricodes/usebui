import { createRoot } from 'react-dom/client'

import { DOCK_HOST_ID } from '@/const/dom'
import { getBrowserContext } from '@/browser/context'
import { watchAudioContextLifecycle } from '@/services/tts'

import { App } from './App'

console.log('Bui content script loaded.')

function mount() {
  const host = document.createElement('div')
  host.id = DOCK_HOST_ID
  document.documentElement.appendChild(host)

  const shadow = host.attachShadow({ mode: 'open' })

  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = chrome.runtime.getURL('dock.css')
  shadow.appendChild(link)

  const mountPoint = document.createElement('div')
  shadow.appendChild(mountPoint)

  createRoot(mountPoint).render(<App />)
}

mount()
watchAudioContextLifecycle()
window.__buiGetBrowserContext = getBrowserContext
