const BUI_MOVED_MS = 2000

let userWindow: number | undefined
let buiMovedAt = 0

export function noteHelperMove(): void {
  buiMovedAt = Date.now()
}

export function allowHelperFocus(): void {
  buiMovedAt = 0
}

type FocusChange = {
  focused: number
  isHelper: boolean
  userWindow: number | undefined
  sinceBuiMovedMs: number
}

export function windowToGiveBack(change: FocusChange): number | undefined {
  if (!change.isHelper || change.userWindow === undefined) return undefined
  return change.sinceBuiMovedMs < BUI_MOVED_MS ? change.userWindow : undefined
}

export function guardHelperFocus(isHelperWindow: (windowId: number) => boolean): void {
  void chrome.windows
    .getLastFocused()
    .then((window) => {
      if (window.id !== undefined && !isHelperWindow(window.id)) userWindow ??= window.id
    })
    .catch(() => undefined)
  chrome.windows.onFocusChanged.addListener((focused) => {
    if (focused === chrome.windows.WINDOW_ID_NONE) return
    const isHelper = isHelperWindow(focused)
    const back = windowToGiveBack({
      focused,
      isHelper,
      userWindow,
      sinceBuiMovedMs: Date.now() - buiMovedAt,
    })
    if (!isHelper) userWindow = focused
    if (back !== undefined)
      void chrome.windows.update(back, { focused: true }).catch(() => undefined)
  })
}
