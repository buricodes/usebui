import type { ScreenPoint } from '@/services/trustedInput/protocol'

import { dragMoves, dragStart, dropAt, release, WAIT_METHOD } from './commands'
import type { DebuggerCommand } from './commands'

const DRAG_INTERCEPTED = 'Input.dragIntercepted'

export async function sendCommand(target: chrome.debugger.Debuggee, command: DebuggerCommand) {
  if (command.method === WAIT_METHOD) {
    await new Promise((resolve) => setTimeout(resolve, Number(command.params.ms) || 0))
    return
  }
  await chrome.debugger.sendCommand(target, command.method, command.params)
}

function watchIntercepted(tabId: number | undefined) {
  let data: unknown = null
  const listener = (source: chrome.debugger.Debuggee, method: string, params?: object) => {
    if (source.tabId !== tabId || method !== DRAG_INTERCEPTED) return
    data = (params as { data?: unknown } | undefined)?.data ?? null
  }
  chrome.debugger.onEvent.addListener(listener)
  return {
    data: () => data,
    stop: () => chrome.debugger.onEvent.removeListener(listener),
  }
}

async function setIntercept(target: chrome.debugger.Debuggee, enabled: boolean) {
  await chrome.debugger.sendCommand(target, 'Input.setInterceptDrags', { enabled })
}

export async function sendDragDrop(
  target: chrome.debugger.Debuggee,
  from: ScreenPoint,
  to: ScreenPoint,
) {
  const intercepted = watchIntercepted(target.tabId)
  await setIntercept(target, true)
  try {
    for (const command of [...dragStart(from), ...dragMoves(from, to)]) {
      await sendCommand(target, command)
    }
    const data = intercepted.data()
    if (data) for (const command of dropAt(to, data)) await sendCommand(target, command)
    await sendCommand(target, release(to))
  } finally {
    intercepted.stop()
    await setIntercept(target, false).catch(() => undefined)
  }
}
