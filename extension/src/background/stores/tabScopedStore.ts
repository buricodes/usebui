export function createTabScopedStore<T>(keyPrefix: string) {
  function keyFor(tabId: number): string {
    return `${keyPrefix}-${tabId}`
  }

  async function save(tabId: number, value: T): Promise<void> {
    await chrome.storage.session.set({ [keyFor(tabId)]: value })
  }

  async function load(tabId: number): Promise<T | null> {
    const key = keyFor(tabId)
    const stored = await chrome.storage.session.get(key)
    return (stored[key] as T | undefined) ?? null
  }

  async function clear(tabId: number): Promise<void> {
    await chrome.storage.session.remove(keyFor(tabId))
  }

  let cleanupRegistered = false

  function registerTabCleanup(): void {
    if (cleanupRegistered) return
    cleanupRegistered = true
    chrome.tabs.onRemoved.addListener((tabId) => {
      void clear(tabId)
    })
  }

  return { save, load, clear, registerTabCleanup }
}
