import { useEffect, useRef } from 'react'

import { IS_DEVELOPMENT } from '@/lib/env'

import { DEV_PANEL_READY, isDevPanelPage, readDevPanelRequest } from './devPanelBridge'

type DevPanelActions = { ask: (text: string) => void; openPanel: (goal: string) => unknown }

export function useDevPanelBridge(actions: DevPanelActions) {
  const latest = useRef(actions)
  useEffect(() => {
    latest.current = actions
  })

  useEffect(() => {
    if (!IS_DEVELOPMENT || !isDevPanelPage(location.hostname)) return
    const announce = () => window.postMessage({ source: DEV_PANEL_READY }, location.origin)

    function handleMessage(event: MessageEvent) {
      if (event.source !== window) return
      const request = readDevPanelRequest(event.data)
      if (request?.action === 'ping') announce()
      if (request?.action === 'ask') latest.current.ask(request.text)
      if (request?.action === 'panel') void latest.current.openPanel(request.text)
    }

    window.addEventListener('message', handleMessage)
    announce()
    return () => window.removeEventListener('message', handleMessage)
  }, [])
}
