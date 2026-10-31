import { createRoot } from 'react-dom/client'

import { attachBuiRoot, markAsBuiUi } from '@/browser/dom'
import { BUI_HOST_ID } from '@/const/dom'
import { buildBuiFontFaceCss } from '@/lib/buiFonts'
import { watchAudioContextLifecycle } from '@/services/speech'
import { listenForPageRequests } from '@/verification/pageRequests'
import tailwindCss from '@/styles/globals.css?inline'

import { App } from './App'
import { runDiscoveryWorker, workerKind } from './discoveryWorker'
import { runTaskWorker } from './taskWorker'

function mount() {
  const host = document.createElement('div')
  host.id = BUI_HOST_ID
  markAsBuiUi(host)
  document.documentElement.appendChild(host)

  const shadow = attachBuiRoot(host)

  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = chrome.runtime.getURL('content.css')
  shadow.appendChild(link)

  const tailwindStyle = document.createElement('style')
  tailwindStyle.textContent = tailwindCss
  shadow.appendChild(tailwindStyle)

  const fontStyle = document.createElement('style')
  fontStyle.textContent = buildBuiFontFaceCss()
  shadow.appendChild(fontStyle)

  const mountPoint = document.createElement('div')
  shadow.appendChild(mountPoint)

  createRoot(mountPoint).render(<App />)
}

void workerKind().then((kind) => {
  if (kind === 'page') {
    void runDiscoveryWorker()
    return
  }
  if (kind === 'task') {
    void runTaskWorker()
    return
  }
  listenForPageRequests()
  mount()
  watchAudioContextLifecycle()
})
