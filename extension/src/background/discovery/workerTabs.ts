import { listen, listenFromTab } from '@/messaging'
import {
  BUI_DISCOVERY_WORKER_CHECK_MESSAGE,
  BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE,
} from '@/services/discovery/protocol'
import type { WorkerKind } from '@/services/discovery/protocol'
import type { PageSnapshot } from '@/types/discovery'
import { SESSION_STORAGE_KEYS } from '@/const/storage'

const MAX_OPEN_TABS = 10
const PAGE_TIMEOUT_MS = 12_000
const WINDOW_STORAGE_KEY = SESSION_STORAGE_KEYS.discoveryWorkerWindow
const LIGHT_RESOURCE_TYPES: chrome.declarativeNetRequest.ResourceType[] = [
  chrome.declarativeNetRequest.ResourceType.MEDIA,
  chrome.declarativeNetRequest.ResourceType.FONT,
]
const READING_RESOURCE_TYPES = [
  chrome.declarativeNetRequest.ResourceType.IMAGE,
  ...LIGHT_RESOURCE_TYPES,
]

let workerWindowId: number | null = null
let creatingWindow: Promise<number> | null = null
const workerTabs = new Map<number, Exclude<WorkerKind, null>>()
const pendingSnapshots = new Map<number, (snapshot: PageSnapshot | null) => void>()
const slotWaiters: (() => void)[] = []
let usedSlots = 0

function acquireSlot(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  if (usedSlots < MAX_OPEN_TABS) {
    usedSlots += 1
    return Promise.resolve(true)
  }
  return new Promise((resolve) => {
    const waiter = () => {
      usedSlots += 1
      resolve(true)
    }
    slotWaiters.push(waiter)
    signal.addEventListener(
      'abort',
      () => {
        const index = slotWaiters.indexOf(waiter)
        if (index >= 0) slotWaiters.splice(index, 1)
        resolve(false)
      },
      { once: true },
    )
  })
}

function releaseSlot() {
  usedSlots -= 1
  slotWaiters.shift()?.()
}

async function ensureWorkerWindow(): Promise<number> {
  if (workerWindowId !== null) return workerWindowId
  creatingWindow ??= chrome.windows
    .create({ url: 'about:blank', state: 'minimized', focused: false })
    .then(async (created) => {
      if (created?.id === undefined) throw new Error('worker window was not created')
      workerWindowId = created.id
      await chrome.storage.session.set({ [WINDOW_STORAGE_KEY]: created.id })
      return created.id
    })
    .finally(() => {
      creatingWindow = null
    })
  return creatingWindow
}

async function blockHeavyResources(
  tabId: number,
  resourceTypes: chrome.declarativeNetRequest.ResourceType[],
) {
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [tabId],
    addRules: [
      {
        id: tabId,
        priority: 1,
        action: { type: chrome.declarativeNetRequest.RuleActionType.BLOCK },
        condition: { tabIds: [tabId], resourceTypes },
      },
    ],
  })
}

async function closeWorkerTab(tabId: number) {
  workerTabs.delete(tabId)
  pendingSnapshots.get(tabId)?.(null)
  pendingSnapshots.delete(tabId)
  await chrome.declarativeNetRequest
    .updateSessionRules({ removeRuleIds: [tabId] })
    .catch(() => undefined)
  await chrome.tabs.remove(tabId).catch(() => undefined)
}

export async function withWorkerTab<T>(
  kind: Exclude<WorkerKind, null>,
  signal: AbortSignal,
  work: (tabId: number) => Promise<T>,
): Promise<T | null> {
  if (!(await acquireSlot(signal))) return null
  let tabId: number | undefined
  try {
    const windowId = await ensureWorkerWindow()
    const tab = await chrome.tabs.create({ windowId, url: 'about:blank', active: false })
    tabId = tab.id
    if (tabId === undefined) return null
    workerTabs.set(tabId, kind)
    await blockHeavyResources(
      tabId,
      kind === 'page' ? READING_RESOURCE_TYPES : LIGHT_RESOURCE_TYPES,
    )
    return await work(tabId)
  } catch {
    return null
  } finally {
    if (tabId !== undefined && workerTabs.has(tabId)) await closeWorkerTab(tabId)
    releaseSlot()
  }
}

export function isWorkerTab(tabId: number): boolean {
  return workerTabs.has(tabId)
}

function snapshotOf(tabId: number, signal: AbortSignal): Promise<PageSnapshot | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), PAGE_TIMEOUT_MS)
    const finish = (value: PageSnapshot | null) => {
      clearTimeout(timer)
      resolve(value)
    }
    pendingSnapshots.set(tabId, finish)
    signal.addEventListener('abort', () => finish(null), { once: true })
  })
}

export async function loadInWorkerTab(
  url: string,
  origin: string,
  signal: AbortSignal,
): Promise<PageSnapshot | null> {
  return withWorkerTab('page', signal, async (tabId) => {
    await chrome.tabs.update(tabId, { url, muted: true })
    const snapshot = await snapshotOf(tabId, signal)
    if (!snapshot || new URL(snapshot.url).origin !== origin) return null
    return snapshot
  })
}

export async function closeWorkerWindow() {
  const windowId = workerWindowId
  workerWindowId = null
  await chrome.storage.session.remove(WINDOW_STORAGE_KEY)
  if (windowId !== null) await chrome.windows.remove(windowId).catch(() => undefined)
}

async function closeStaleWorkerWindow() {
  const stored = await chrome.storage.session.get(WINDOW_STORAGE_KEY)
  const windowId = stored[WINDOW_STORAGE_KEY] as number | undefined
  if (windowId === undefined) return
  await chrome.windows.remove(windowId).catch(() => undefined)
  await chrome.storage.session.remove(WINDOW_STORAGE_KEY)
}

export function registerWorkerTabHandlers() {
  void closeStaleWorkerWindow()

  listen(BUI_DISCOVERY_WORKER_CHECK_MESSAGE, (_message, sender) => {
    const tabId = sender.tab?.id
    return tabId === undefined ? null : (workerTabs.get(tabId) ?? null)
  })

  listenFromTab(BUI_DISCOVERY_WORKER_SNAPSHOT_MESSAGE, (message, tabId) => {
    pendingSnapshots.get(tabId)?.(message.snapshot)
    pendingSnapshots.delete(tabId)
    return undefined
  })

  chrome.tabs.onRemoved.addListener((tabId) => {
    if (workerTabs.has(tabId)) void closeWorkerTab(tabId)
  })

  chrome.windows.onRemoved.addListener((windowId) => {
    if (windowId !== workerWindowId) return
    workerWindowId = null
    void chrome.storage.session.remove(WINDOW_STORAGE_KEY)
  })
}
