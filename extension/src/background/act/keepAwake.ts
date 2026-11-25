const PING_MS = 20_000

let timer: ReturnType<typeof setInterval> | undefined
const busyOwners = new Set<string>()

export function keepAwake(owner: string, busy: boolean): void {
  if (busy) busyOwners.add(owner)
  else busyOwners.delete(owner)
  if (busyOwners.size > 0 && !timer) {
    timer = setInterval(() => void chrome.runtime.getPlatformInfo(), PING_MS)
  }
  if (busyOwners.size === 0 && timer) {
    clearInterval(timer)
    timer = undefined
  }
}
