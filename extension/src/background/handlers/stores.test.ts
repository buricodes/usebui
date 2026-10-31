import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'

import { registerStoreHandlers } from './stores'

const handlers = vi.hoisted(() => new Map<string, (message: unknown, sender: unknown) => unknown>())
const hiddenTabs = vi.hoisted(() => new Set<number>())
const saveTask = vi.hoisted(() => vi.fn(async () => undefined))

vi.mock('@/messaging', () => ({
  listen: (type: string, handle: (message: unknown, sender: unknown) => unknown) => {
    handlers.set(type, handle)
    return () => undefined
  },
  listenFromTab: () => () => undefined,
}))
vi.mock('../discovery/workerTabs', () => ({ isWorkerTab: (id: number) => hiddenTabs.has(id) }))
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
  hiddenTabs.clear()
  tabsCreate.mockClear()
  tabsUpdate.mockClear()
  saveTask.mockClear()
  vi.stubGlobal('chrome', { tabs: { create: tabsCreate, update: tabsUpdate } })
  registerStoreHandlers()
})

describe('opening a web search', () => {
  it('stays inside a hidden tab instead of opening one the user can see', async () => {
    hiddenTabs.add(7)
    openUrl(7)
    await vi.waitFor(() => expect(tabsUpdate).toHaveBeenCalled())
    expect(tabsUpdate).toHaveBeenCalledWith(7, { url: 'https://www.google.com/search?q=gta' })
    expect(saveTask).toHaveBeenCalledWith(7, task)
    expect(tabsCreate).not.toHaveBeenCalled()
  })

  it('opens a new tab from the user page as before', () => {
    openUrl(3)
    expect(tabsCreate).toHaveBeenCalledOnce()
    expect(tabsUpdate).not.toHaveBeenCalled()
  })
})
