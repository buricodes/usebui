import { noteHelperMove } from '../act/helperFocus'

const helperWindows = new Map<string, number>()

export function rememberHelperWindow(key: string, windowId: number): void {
  helperWindows.set(key, windowId)
}

export function forgetHelperWindow(key: string): void {
  helperWindows.delete(key)
}

export function isHelperWindow(windowId: number): boolean {
  return [...helperWindows.values()].includes(windowId)
}

export async function openHelperWindow(windowId: number | undefined, url: string) {
  noteHelperMove()
  const below = await chrome.windows
    .get(windowId ?? chrome.windows.WINDOW_ID_CURRENT)
    .catch(() => undefined)
  const bounds = { left: below?.left, top: below?.top, width: below?.width, height: below?.height }
  const opened = await chrome.windows
    .create({ url, focused: false, type: 'normal', ...bounds })
    .catch(() => undefined)
  return opened?.tabs?.[0]
}
