import { TIMED_OUT, withTimeout } from '@/lib/timing'
import type { TrustedInputResult, TrustedStep } from '@/services/trustedInput/protocol'

import { debuggerCommands } from './commands'

const DEBUGGER_VERSION = '1.3'
const SESSION_TIMEOUT_MS = 10_000
const OTHER_EXTENSION_FRAME = /chrome-extension:\/\/ URL of different extension/

const busyTabs = new Set<number>()
const cancelledTabs = new Set<number>()

function isMac(): boolean {
  return /Mac/.test(navigator.userAgent)
}

export function watchForCancel() {
  chrome.debugger.onDetach.addListener((source, reason) => {
    if (reason === 'canceled_by_user' && source.tabId !== undefined) cancelledTabs.add(source.tabId)
  })
}

async function sendSteps(target: chrome.debugger.Debuggee, steps: TrustedStep[]) {
  const mac = isMac()
  for (const command of steps.flatMap((step) => debuggerCommands(step, mac))) {
    await chrome.debugger.sendCommand(target, command.method, command.params)
  }
}

async function runAttached(tabId: number, steps: TrustedStep[]): Promise<TrustedInputResult> {
  const target = { tabId }
  try {
    await chrome.debugger.attach(target, DEBUGGER_VERSION)
  } catch (error) {
    return OTHER_EXTENSION_FRAME.test(String(error)) ? 'blocked' : 'unavailable'
  }
  try {
    const sent = await withTimeout(sendSteps(target, steps), SESSION_TIMEOUT_MS)
    return sent === TIMED_OUT ? 'failed' : 'done'
  } catch {
    return cancelledTabs.has(tabId) ? 'cancelled' : 'failed'
  } finally {
    await chrome.debugger.detach(target).catch(() => undefined)
  }
}

export async function runTrustedInput(
  tabId: number,
  steps: TrustedStep[],
): Promise<TrustedInputResult> {
  if (!chrome.debugger) return 'unavailable'
  if (busyTabs.has(tabId)) return 'failed'
  busyTabs.add(tabId)
  cancelledTabs.delete(tabId)
  try {
    return await runAttached(tabId, steps)
  } finally {
    busyTabs.delete(tabId)
  }
}
