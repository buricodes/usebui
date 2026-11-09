import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'

import { registerStoreHandlers } from './stores'

const handlers = vi.hoisted(() => new Map<string, (message: unknown, sender: unknown) => unknown>())
const saveTask = vi.hoisted(() => vi.fn(async () => undefined))

vi.mock('@/messaging', () => ({
  listen: (type: string, handle: (message: unknown, sender: unknown) => unknown) => {
    handlers.set(type, handle)
    return () => undefined
  },
  listenFromTab: () => () => undefined,
}))
vi.mock('../stores/taskStore', () => ({ saveTask, loadTask: vi.fn(), clearTask: vi.fn() }))
vi.mock('../stores/agentJobStore', () => ({}))
vi.mock('../stores/conversationMemoryStore', () => ({}))
vi.mock('../stores/savedConversationStore', () => ({}))
vi.mock('../stores/pendingReplyStore', () => ({}))

const tabsCreate = vi.fn()
const tabsUpdate = vi.fn(async () => undefined)
const task = { taskId: 'run-1' }

function openUrl(fromTab: number) {
  const message = { type: BUI_OPEN_URL_MESSAGE, url: 'https://www.google.com/search?q=gta', task }
  handlers.get(BUI_OPEN_URL_MESSAGE)!(message, { tab: { id: fromTab } })
}

beforeEach(() => {
  tabsCreate.mockClear()
  tabsUpdate.mockClear()
  saveTask.mockClear()
  vi.stubGlobal('chrome', { tabs: { create: tabsCreate, update: tabsUpdate } })
  registerStoreHandlers()
})

describe('opening a web search', () => {
  it('opens it in the same tab and carries the task there, never in a new tab', async () => {
    openUrl(3)
    await vi.waitFor(() => expect(tabsUpdate).toHaveBeenCalled())
    expect(tabsUpdate).toHaveBeenCalledWith(3, { url: 'https://www.google.com/search?q=gta' })
    expect(saveTask).toHaveBeenCalledWith(3, task)
    expect(tabsCreate).not.toHaveBeenCalled()
  })
})
