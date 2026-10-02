import { describeException } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import {
  BUI_MIC_ACTIVITY_MESSAGE,
  BUI_MIC_RECORDED_MESSAGE,
  BUI_MIC_START_MESSAGE,
  BUI_MIC_STATE_MESSAGE,
  BUI_MIC_STATUS_MESSAGE,
  BUI_MIC_STOP_MESSAGE,
  BUI_OFFSCREEN_ACTIVITY_MESSAGE,
  BUI_OFFSCREEN_FINISHED_MESSAGE,
  BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
  BUI_OFFSCREEN_START_MESSAGE,
  BUI_OFFSCREEN_STATUS_MESSAGE,
  BUI_OFFSCREEN_STOP_MESSAGE,
  BUI_STT_TOKEN_MESSAGE,
} from '@/services/voice/protocol'
import type {
  MicRecordedMessage,
  MicStartReply,
  MicStateMessage,
  MicStatus,
  OffscreenFinishedMessage,
  OffscreenStartMessage,
} from '@/services/voice/protocol'

import { backendJson } from '../backendFetch'
import { onMessage, onTabMessage } from '../messaging'
import { resetJourney } from './journey'
import { ensureOffscreen } from '../offscreen'

const GRANT_URL = 'src/options/index.html#microphone'

async function toOffscreen<T>(message: { type: string }, fallback: T): Promise<T> {
  if (!(await chrome.offscreen.hasDocument())) return fallback
  const reply = (await chrome.runtime.sendMessage(message).catch(() => undefined)) as T | undefined
  return reply ?? fallback
}

async function broadcastState(listening: boolean, exceptTabId?: number) {
  const message: MicStateMessage = { type: BUI_MIC_STATE_MESSAGE, listening }
  const tabs = await chrome.tabs.query({})
  for (const tab of tabs) {
    if (tab.id === undefined || tab.id === exceptTabId) continue
    chrome.tabs.sendMessage(tab.id, message).catch(() => undefined)
  }
}

async function start(tabId: number): Promise<MicStartReply> {
  try {
    await ensureOffscreen()
  } catch (error) {
    pushDebugLogs([`[mic] offscreen unavailable: ${describeException(error)}`])
    return { ok: false, reason: 'no-offscreen' }
  }
  const message: OffscreenStartMessage = { type: BUI_OFFSCREEN_START_MESSAGE, tabId }
  const reply = await toOffscreen<MicStartReply>(message, { ok: false, reason: 'no-offscreen' })
  if (reply.ok) {
    resetJourney()
    void broadcastState(true)
  } else if (reply.reason === 'needs-grant')
    void chrome.tabs.create({ url: chrome.runtime.getURL(GRANT_URL) })
  return reply
}

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab?.id
}

async function deliver(message: OffscreenFinishedMessage) {
  const recorded: MicRecordedMessage = {
    type: BUI_MIC_RECORDED_MESSAGE,
    recording: message.recording,
  }
  const targets = [await activeTabId(), message.startTabId].filter(
    (tabId): tabId is number => tabId !== undefined,
  )
  for (const tabId of new Set(targets)) {
    try {
      await chrome.tabs.sendMessage(tabId, recorded)
      void broadcastState(false, tabId)
      return
    } catch {
      continue
    }
  }
  pushDebugLogs(['[mic] recording finished but no Bui tab could take it'])
  void broadcastState(false)
}

export function registerMicHandlers() {
  onTabMessage<{ type: typeof BUI_MIC_START_MESSAGE }>(BUI_MIC_START_MESSAGE, (_message, tabId) =>
    start(tabId),
  )
  onMessage<{ type: typeof BUI_MIC_STOP_MESSAGE }>(BUI_MIC_STOP_MESSAGE, () =>
    toOffscreen<MicStatus>({ type: BUI_OFFSCREEN_STOP_MESSAGE }, { listening: false }),
  )
  onMessage<{ type: typeof BUI_MIC_STATUS_MESSAGE }>(BUI_MIC_STATUS_MESSAGE, () =>
    toOffscreen<MicStatus>({ type: BUI_OFFSCREEN_STATUS_MESSAGE }, { listening: false }),
  )
  onMessage<{ type: typeof BUI_MIC_ACTIVITY_MESSAGE }>(BUI_MIC_ACTIVITY_MESSAGE, () => {
    void toOffscreen({ type: BUI_OFFSCREEN_ACTIVITY_MESSAGE }, undefined)
  })
  onMessage<OffscreenFinishedMessage>(BUI_OFFSCREEN_FINISHED_MESSAGE, (message) => {
    void deliver(message)
  })
  onMessage<{ type: typeof BUI_STT_TOKEN_MESSAGE }>(BUI_STT_TOKEN_MESSAGE, () =>
    backendJson<{ token?: string }>('stt-token', '/api/v1/stt/token', { method: 'POST' }),
  )
  onMessage<{ type: typeof BUI_OFFSCREEN_HEARTBEAT_MESSAGE }>(
    BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
    () => undefined,
  )
}
