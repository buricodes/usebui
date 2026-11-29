import {
  BUI_MIC_ACTIVITY_MESSAGE,
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
  BUI_STT_TOKEN_MESSAGE,
} from '@/services/voice/protocol'
import {
  BUI_OFFSCREEN_ACTIVITY_MESSAGE,
  BUI_OFFSCREEN_FINISHED_MESSAGE,
  BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
  BUI_OFFSCREEN_START_MESSAGE,
  BUI_OFFSCREEN_STATUS_MESSAGE,
  BUI_OFFSCREEN_STOP_MESSAGE,
} from '@/offscreen/protocol'
import type { MicRecordedMessage, MicStartReply, MicStateMessage } from '@/services/voice/protocol'
import type { OffscreenFinishedMessage, OffscreenStartMessage } from '@/offscreen/protocol'
import { listen, listenFromTab, notifyTab, sendToTab, trySend } from '@/messaging'
import { TIMED_OUT, withTimeout } from '@/lib/timing'
import { MIC_GRANT_PAGE } from '@/services/voice/micPermission'
import type { AnyRequest, ResponseOf } from '@/messaging'

import { backendJson } from '../backendFetch'
import { withTranscript } from '../fallbackTranscript'
import { resetJourney } from './journey'
import { ensureOffscreen, reopenOffscreen } from '../offscreen'
import { createTokenStash } from '../sttTokenStash'

async function toOffscreen<M extends AnyRequest>(
  message: M,
  fallback: ResponseOf<M['type']>,
): Promise<ResponseOf<M['type']>> {
  if (!(await chrome.offscreen.hasDocument())) return fallback
  return (await trySend(message)) ?? fallback
}

async function broadcastState(listening: boolean, exceptTabId?: number) {
  const message: MicStateMessage = { type: BUI_MIC_STATE_MESSAGE, listening }
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    if (tab.id === undefined || tab.id === exceptTabId) continue
    notifyTab(tab.id, message)
  }
}

const OFFSCREEN_REPLY_MS = 8000

async function askToStart(tabId: number, keyterms: string[]): Promise<MicStartReply | null> {
  await ensureOffscreen()
  const message: OffscreenStartMessage = { type: BUI_OFFSCREEN_START_MESSAGE, tabId, keyterms }
  const reply = await withTimeout(trySend(message), OFFSCREEN_REPLY_MS)
  return reply === TIMED_OUT || reply === undefined ? null : reply
}

async function startInOffscreen(tabId: number, keyterms: string[]): Promise<MicStartReply> {
  try {
    const reply = await askToStart(tabId, keyterms)
    if (reply) return reply
    await reopenOffscreen()
    return (await askToStart(tabId, keyterms)) ?? { ok: false, reason: 'unknown' }
  } catch {
    return { ok: false, reason: 'unknown' }
  }
}

async function start(tabId: number, keyterms: string[]): Promise<MicStartReply> {
  const reply = await startInOffscreen(tabId, keyterms)
  if (reply.ok) {
    resetJourney()
    void broadcastState(true)
  } else if (reply.reason === 'needs-grant' || reply.reason === 'mic-blocked')
    void chrome.tabs.create({ url: chrome.runtime.getURL(MIC_GRANT_PAGE) })
  return reply
}

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab?.id
}

async function deliver(message: OffscreenFinishedMessage) {
  const recorded: MicRecordedMessage = {
    type: BUI_MIC_RECORDED_MESSAGE,
    recording: await withTranscript(message.recording),
  }
  const targets = [await activeTabId(), message.startTabId].filter(
    (tabId): tabId is number => tabId !== undefined,
  )
  for (const tabId of new Set(targets)) {
    try {
      await sendToTab(tabId, recorded)
      void broadcastState(false, tabId)
      return
    } catch {
      continue
    }
  }
  void broadcastState(false)
}

const sttTokens = createTokenStash(() =>
  backendJson<{ token?: string }>('/api/v1/stt/token', { method: 'POST' }),
)

export function registerMicHandlers() {
  chrome.tabs.onActivated.addListener(() => sttTokens.prime())
  chrome.windows.onFocusChanged.addListener((windowId) => {
    if (windowId !== chrome.windows.WINDOW_ID_NONE) sttTokens.prime()
  })
  chrome.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === chrome.runtime.OnInstalledReason.INSTALL) {
      void chrome.tabs.create({ url: chrome.runtime.getURL(MIC_GRANT_PAGE) })
    }
  })
  listenFromTab(BUI_MIC_START_MESSAGE, (message, tabId) => start(tabId, message.keyterms ?? []))
  listen(BUI_MIC_STOP_MESSAGE, () =>
    toOffscreen({ type: BUI_OFFSCREEN_STOP_MESSAGE }, { listening: false }),
  )
  listen(BUI_MIC_STATUS_MESSAGE, () =>
    toOffscreen({ type: BUI_OFFSCREEN_STATUS_MESSAGE }, { listening: false }),
  )
  listen(BUI_MIC_ACTIVITY_MESSAGE, () => {
    void toOffscreen({ type: BUI_OFFSCREEN_ACTIVITY_MESSAGE }, { listening: false })
  })
  listen(BUI_OFFSCREEN_FINISHED_MESSAGE, (message) => {
    void deliver(message)
  })
  listen(BUI_STT_TOKEN_MESSAGE, () => sttTokens.take())
  listen(BUI_OFFSCREEN_HEARTBEAT_MESSAGE, () => undefined)
}
