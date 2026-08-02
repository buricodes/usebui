import type { TaskState } from '@/session/taskState'

function keyFor(tabId: number): string {
  return `bui-task-${tabId}`
}

export async function saveTask(tabId: number, task: TaskState): Promise<void> {
  await chrome.storage.session.set({ [keyFor(tabId)]: task })
}

export async function loadTask(tabId: number): Promise<TaskState | null> {
  const key = keyFor(tabId)
  const stored = await chrome.storage.session.get(key)
  return (stored[key] as TaskState | undefined) ?? null
}

export async function clearTask(tabId: number): Promise<void> {
  await chrome.storage.session.remove(keyFor(tabId))
}

let cleanupRegistered = false

export function registerTabCleanup(): void {
  if (cleanupRegistered) return
  cleanupRegistered = true
  chrome.tabs.onRemoved.addListener((tabId) => {
    clearTask(tabId)
  })
}
