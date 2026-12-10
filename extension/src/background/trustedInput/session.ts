import { TIMED_OUT, withTimeout } from '@/lib/timing'
import type { TrustedInputResult, TrustedStep } from '@/services/trustedInput/protocol'

import { debuggerCommands } from './commands'
import { sendCommand, sendDragDrop } from './dragDrop'

const DEBUGGER_VERSION = '1.3'
const SESSION_TIMEOUT_MS = 10_000
const SHOT_QUALITY = 70
const OTHER_EXTENSION_FRAME = /chrome-extension:\/\/ URL of different extension/

const busyTabs = new Set<number>()
const cancelledTabs = new Set<number>()
const heldTabs = new Set<number>()
const focusedTabs = new Set<number>()

function isMac(): boolean {
  return /Mac/.test(navigator.userAgent)
}

export function watchForCancel() {
  chrome.debugger.onDetach.addListener((source, reason) => {
    if (source.tabId === undefined) return
    heldTabs.delete(source.tabId)
    focusedTabs.delete(source.tabId)
    if (reason === 'canceled_by_user') cancelledTabs.add(source.tabId)
  })
}

async function sendSteps(target: chrome.debugger.Debuggee, steps: TrustedStep[]) {
  const mac = isMac()
  for (const step of steps) {
    if (step.kind === 'dragDrop') {
      await sendDragDrop(target, step.from, step.to)
      continue
    }
    for (const command of debuggerCommands(step, mac)) await sendCommand(target, command)
  }
}

async function runHeld(tabId: number, steps: TrustedStep[]): Promise<TrustedInputResult> {
  try {
    const sent = await withTimeout(sendSteps({ tabId }, steps), SESSION_TIMEOUT_MS)
    return sent === TIMED_OUT ? 'failed' : 'done'
  } catch {
    return cancelledTabs.has(tabId) ? 'cancelled' : 'failed'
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
    return await runHeld(tabId, steps)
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
    return heldTabs.has(tabId) ? await runHeld(tabId, steps) : await runAttached(tabId, steps)
  } finally {
    busyTabs.delete(tabId)
  }
}

export async function holdDebugger(tabId: number): Promise<boolean> {
  if (!chrome.debugger) return false
  if (heldTabs.has(tabId)) return true
  try {
    await chrome.debugger.attach({ tabId }, DEBUGGER_VERSION)
  } catch {
    return false
  }
  heldTabs.add(tabId)
  cancelledTabs.delete(tabId)
  return true
}

export async function holdAsFocused(tabId: number): Promise<boolean> {
  if (!(await holdDebugger(tabId))) return false
  if (focusedTabs.has(tabId)) return true
  const emulated = await chrome.debugger
    .sendCommand({ tabId }, 'Emulation.setFocusEmulationEnabled', { enabled: true })
    .then(() => true)
    .catch(() => false)
  if (emulated) focusedTabs.add(tabId)
  return true
}

export async function captureHeldTab(tabId: number): Promise<string | undefined> {
  if (!(await holdAsFocused(tabId))) return undefined
  const shot = (await chrome.debugger
    .sendCommand({ tabId }, 'Page.captureScreenshot', { format: 'jpeg', quality: SHOT_QUALITY })
    .catch(() => undefined)) as { data?: string } | undefined
  return shot?.data ? `data:image/jpeg;base64,${shot.data}` : undefined
}

export async function releaseDebugger(tabId: number): Promise<void> {
  focusedTabs.delete(tabId)
  if (!heldTabs.delete(tabId)) return
  await chrome.debugger.detach({ tabId }).catch(() => undefined)
}
