import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BUI_OFFSCREEN_START_MESSAGE } from '@/offscreen/protocol'
import { BUI_MIC_START_MESSAGE } from '@/services/voice/protocol'
import type { MicStartReply } from '@/services/voice/protocol'

import { registerMicHandlers } from './mic'

const messaging = vi.hoisted(() => ({
  fromTab: new Map<string, (message: unknown, tabId: number) => unknown>(),
  trySend: vi.fn(),
}))
const offscreen = vi.hoisted(() => ({
  ensureOffscreen: vi.fn(async () => undefined),
  reopenOffscreen: vi.fn(async () => undefined),
}))

vi.mock('@/messaging', () => ({
  listen: () => () => undefined,
  listenFromTab: (type: string, handle: (message: unknown, tabId: number) => unknown) => {
    messaging.fromTab.set(type, handle)
    return () => undefined
  },
  notifyTab: () => undefined,
  sendToTab: async () => undefined,
  trySend: messaging.trySend,
}))
vi.mock('../offscreen', () => offscreen)
vi.mock('../backendFetch', () => ({ backendJson: vi.fn() }))
vi.mock('./journey', () => ({ resetJourney: () => undefined }))

const tabsCreate = vi.fn()

function startFromTab(): Promise<MicStartReply> {
  const handle = messaging.fromTab.get(BUI_MIC_START_MESSAGE)!
  return handle({ type: BUI_MIC_START_MESSAGE }, 4) as Promise<MicStartReply>
}

function startAttempts(): number {
  return messaging.trySend.mock.calls.filter(
    ([message]) => (message as { type: string }).type === BUI_OFFSCREEN_START_MESSAGE,
  ).length
}

beforeEach(() => {
  vi.useRealTimers()
  messaging.trySend.mockReset()
  offscreen.ensureOffscreen.mockClear()
  offscreen.reopenOffscreen.mockClear()
  tabsCreate.mockClear()
  vi.stubGlobal('chrome', {
    runtime: {
      onInstalled: { addListener: () => undefined },
      OnInstalledReason: { INSTALL: 'install' },
      getURL: (path: string) => `chrome-extension://bui/${path}`,
    },
    tabs: {
      query: async () => [],
      create: tabsCreate,
      onActivated: { addListener: () => undefined },
    },
    windows: { WINDOW_ID_NONE: -1, onFocusChanged: { addListener: () => undefined } },
  })
  registerMicHandlers()
})

describe('starting the microphone', () => {
  it('listens through the offscreen page when it answers', async () => {
    messaging.trySend.mockResolvedValue({ ok: true })
    expect(await startFromTab()).toEqual({ ok: true })
    expect(offscreen.reopenOffscreen).not.toHaveBeenCalled()
  })

  it('reopens an offscreen page that never answers and tries once more', async () => {
    messaging.trySend.mockResolvedValueOnce(undefined).mockResolvedValueOnce({ ok: true })
    expect(await startFromTab()).toEqual({ ok: true })
    expect(offscreen.reopenOffscreen).toHaveBeenCalledOnce()
    expect(startAttempts()).toBe(2)
  })

  it('reopens an offscreen page that hangs', async () => {
    vi.useFakeTimers()
    messaging.trySend
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValueOnce({ ok: true })
    const reply = startFromTab()
    await vi.advanceTimersByTimeAsync(8000)
    expect(await reply).toEqual({ ok: true })
    expect(offscreen.reopenOffscreen).toHaveBeenCalledOnce()
  })

  it('gives up with an error after the second try fails, without opening pages', async () => {
    messaging.trySend.mockResolvedValue(undefined)
    expect(await startFromTab()).toEqual({ ok: false, reason: 'unknown' })
    expect(startAttempts()).toBe(2)
    expect(tabsCreate).not.toHaveBeenCalled()
  })

  it('gives up with an error when the offscreen page cannot be made', async () => {
    offscreen.ensureOffscreen.mockRejectedValueOnce(new Error('offscreen failed'))
    offscreen.reopenOffscreen.mockRejectedValueOnce(new Error('offscreen failed'))
    expect(await startFromTab()).toEqual({ ok: false, reason: 'unknown' })
  })

  it('opens the microphone page when permission is still needed', async () => {
    messaging.trySend.mockResolvedValue({ ok: false, reason: 'needs-grant' })
    expect(await startFromTab()).toEqual({ ok: false, reason: 'needs-grant' })
    expect(offscreen.reopenOffscreen).not.toHaveBeenCalled()
    expect(tabsCreate).toHaveBeenCalledOnce()
  })
})
