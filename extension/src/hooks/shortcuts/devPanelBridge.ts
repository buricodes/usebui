import { isRecord } from '@/lib/backendError'

const DEV_PANEL_SOURCE = 'bui-dev-panel'
export const DEV_PANEL_READY = 'bui-dev-panel-ready'

type DevPanelRequest = { action: 'ask' | 'panel' | 'ping'; text: string }

const ACTIONS = new Set(['ask', 'panel', 'ping'])

export function isDevPanelPage(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

export function readDevPanelRequest(data: unknown): DevPanelRequest | null {
  if (!isRecord(data) || data.source !== DEV_PANEL_SOURCE) return null
  const { action, text } = data
  if (typeof action !== 'string' || !ACTIONS.has(action)) return null
  const clean = typeof text === 'string' ? text.trim() : ''
  if (action !== 'ping' && clean === '') return null
  return { action: action as DevPanelRequest['action'], text: clean }
}
