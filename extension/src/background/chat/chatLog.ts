import { LOCAL_STORAGE_KEYS } from '@/const/storage'
import { notifyTab } from '@/messaging'
import { BUI_CHAT_MESSAGE } from '@/services/chat/protocol'
import { todaysLines, withLine } from '@/session/chatLines'
import type { ChatLine, ChatRole } from '@/session/chatLines'

const KEY = LOCAL_STORAGE_KEYS.chatLog

let writes: Promise<void> = Promise.resolve()

export async function chatLines(): Promise<ChatLine[]> {
  const stored = await chrome.storage.local.get(KEY).catch(() => ({}) as Record<string, unknown>)
  const lines: unknown = stored[KEY]
  return Array.isArray(lines) ? todaysLines(lines as ChatLine[], Date.now()) : []
}

function publish(lines: ChatLine[]) {
  void chrome.tabs.query({ active: true }).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) notifyTab(tab.id, { type: BUI_CHAT_MESSAGE, lines })
    }
  })
}

async function append(role: ChatRole, text: string) {
  const lines = await chatLines()
  const next = withLine(lines, { id: crypto.randomUUID(), role, text, at: Date.now() })
  if (next === lines) return
  await chrome.storage.local.set({ [KEY]: next })
  publish(next)
}

export function addChatLine(role: ChatRole, text: string | undefined): void {
  if (!text?.trim()) return
  writes = writes.then(() => append(role, text)).catch(() => undefined)
}
