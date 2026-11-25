import { describeException } from '@/lib/backendError'
import { wait } from '@/lib/timing'
import { notifyTab, sendToTab } from '@/messaging'
import type { AnyRequest, ResponseOf } from '@/messaging'
import {
  BUI_ACT_CAPTURE_MESSAGE,
  BUI_ACT_HIDE_MESSAGE,
  BUI_ACT_READY_MESSAGE,
  BUI_ACT_SHOW_MESSAGE,
  BUI_ACT_STEP_MESSAGE,
} from '@/services/act/protocol'
import type { ActCapture, ActStepRequest } from '@/services/act/protocol'

type StepToRun = Omit<ActStepRequest, 'type'>

const POLL_MS = 150
const READY_TIMEOUT_MS = 15_000
const STILL_LOADING_MS = 6_000
const NO_RECEIVER = /Receiving end does not exist|Could not establish connection/i
export const PAGE_CHANGING = 'ok, the page is changing'

function isLoaded(tabId: number): Promise<boolean | null> {
  return chrome.tabs.get(tabId).then(
    (tab) => tab.status === 'complete',
    () => null,
  )
}

async function answers(tabId: number): Promise<boolean> {
  return sendToTab(tabId, { type: BUI_ACT_READY_MESSAGE }).then(
    (ready) => ready === true,
    () => false,
  )
}

async function waitForTab(tabId: number, signal: AbortSignal): Promise<boolean> {
  const started = Date.now()
  while (Date.now() < started + READY_TIMEOUT_MS && !signal.aborted) {
    const loaded = await isLoaded(tabId)
    if (loaded === null) return false
    const usable = loaded || Date.now() >= started + STILL_LOADING_MS
    if (usable && (await answers(tabId))) return true
    await wait(POLL_MS)
  }
  return false
}

async function askReadyTab<M extends AnyRequest>(
  tabId: number,
  message: M,
  signal: AbortSignal,
): Promise<ResponseOf<M['type']> | undefined> {
  const deadline = Date.now() + READY_TIMEOUT_MS
  while (Date.now() < deadline && !signal.aborted) {
    if (!(await waitForTab(tabId, signal))) return undefined
    const reply = await sendToTab(tabId, message).catch(() => undefined)
    if (reply !== undefined) return reply
    await wait(POLL_MS)
  }
  return undefined
}

export function captureTab(
  tabId: number,
  look: { previousUrl: string | undefined; awaitChange: boolean },
  signal: AbortSignal,
): Promise<ActCapture | undefined> {
  const settle = look.previousUrl !== undefined
  return askReadyTab(tabId, { type: BUI_ACT_CAPTURE_MESSAGE, ...look, settle }, signal)
}

async function sendStep(tabId: number, run: StepToRun): Promise<string> {
  try {
    return (await sendToTab(tabId, { type: BUI_ACT_STEP_MESSAGE, ...run })) ?? PAGE_CHANGING
  } catch (error) {
    if (NO_RECEIVER.test(describeException(error))) throw error
    return PAGE_CHANGING
  }
}

export async function runStepInTab(
  tabId: number,
  run: StepToRun,
  signal: AbortSignal,
): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!(await waitForTab(tabId, signal))) return 'page did not load'
    try {
      return await sendStep(tabId, run)
    } catch {
      await wait(POLL_MS)
    }
  }
  return 'page did not answer'
}

export async function whileBuiHidden<T>(tabId: number, capture: () => Promise<T>): Promise<T> {
  const hidden = await sendToTab(tabId, { type: BUI_ACT_HIDE_MESSAGE }).catch(() => false)
  try {
    return await capture()
  } finally {
    if (hidden) notifyTab(tabId, { type: BUI_ACT_SHOW_MESSAGE })
  }
}
