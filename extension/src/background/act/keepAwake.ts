const PING_MS = 20_000

let timer: ReturnType<typeof setInterval> | undefined

export function keepAwake(busy: boolean): void {
  if (busy && !timer) timer = setInterval(() => void chrome.runtime.getPlatformInfo(), PING_MS)
  if (!busy && timer) {
    clearInterval(timer)
    timer = undefined
  }
}
