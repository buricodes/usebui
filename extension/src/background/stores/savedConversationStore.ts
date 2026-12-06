import { LOCAL_STORAGE_KEYS, SESSION_STORAGE_KEYS } from '@/const/storage'
import { hostOf } from '@/lib/hostOf'
import type { ConversationList } from '@/services/conversations/protocol'
import {
  addPanel,
  keptConversations,
  startConversation,
  upsertConversation,
} from '@/session/savedConversation'
import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

import { createTabScopedStore } from './tabScopedStore'

const conversationIds = createTabScopedStore<string>(SESSION_STORAGE_KEYS.conversationIdPrefix)
const KEY = LOCAL_STORAGE_KEYS.savedConversations
let queue: Promise<unknown> = Promise.resolve()

async function readAll(): Promise<SavedConversation[]> {
  const stored = await chrome.storage.local.get(KEY)
  return keptConversations((stored[KEY] as SavedConversation[] | undefined) ?? [])
}

async function pageOf(tabId: number) {
  const tab = await chrome.tabs.get(tabId).catch(() => undefined)
  return { title: tab?.title ?? '', host: hostOf(tab?.url) }
}

export async function conversationIdFor(tabId: number): Promise<string> {
  const known = await conversationIds.load(tabId)
  if (known) return known
  const id = crypto.randomUUID()
  await conversationIds.save(tabId, id)
  return id
}

function update(tabId: number, change: (conversation: SavedConversation) => SavedConversation) {
  const run = async () => {
    const id = await conversationIdFor(tabId)
    const all = await readAll()
    const existing = all.find((conversation) => conversation.id === id)
    const conversation = existing ?? startConversation(id, await pageOf(tabId), Date.now())
    await chrome.storage.local.set({ [KEY]: upsertConversation(all, change(conversation)) })
  }
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

export async function dropSavedSpeech(): Promise<void> {
  const run = async () => chrome.storage.local.set({ [KEY]: await readAll() })
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

export function recordPanel(tabId: number, panel: SavedPanel): Promise<void> {
  return update(tabId, (conversation) => addPanel(conversation, panel))
}

export async function listConversations(tabId: number): Promise<ConversationList> {
  await queue
  return { conversations: await readAll(), currentId: await conversationIds.load(tabId) }
}

export const registerConversationTabCleanup = conversationIds.registerTabCleanup
