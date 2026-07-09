import { createRoot } from 'react-dom/client'

import { FloatingDock } from './FloatingDock'

console.log('Bui content script loaded.')

function mount() {
  const host = document.createElement('div')
  host.id = 'bui-dock-host'
  document.documentElement.appendChild(host)

  const shadow = host.attachShadow({ mode: 'open' })

  // Loaded as an external stylesheet (not an inline <style> tag) so it isn't
  // blocked by a host page's `style-src` CSP, which can reject inline styles
  // even when a content script inserts them.
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = chrome.runtime.getURL('dock.css')
  shadow.appendChild(link)

  const mountPoint = document.createElement('div')
  shadow.appendChild(mountPoint)

  createRoot(mountPoint).render(<FloatingDock />)
}

mount()
