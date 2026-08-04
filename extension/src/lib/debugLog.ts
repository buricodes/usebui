export type DebugLogEntry = { id: number; timestamp: number; text: string }

const MAX_ENTRIES = 200

let nextId = 0
let entries: DebugLogEntry[] = []
const listeners = new Set<(entries: DebugLogEntry[]) => void>()

export function pushDebugLogs(lines: string[]) {
  if (lines.length === 0) return

  for (const line of lines) console.debug(`[bui] ${line}`)

  const timestamp = Date.now()
  entries = [...entries, ...lines.map((text) => ({ id: nextId++, timestamp, text }))].slice(
    -MAX_ENTRIES,
  )
  listeners.forEach((listener) => listener(entries))
}

export function subscribeToDebugLogs(listener: (entries: DebugLogEntry[]) => void): () => void {
  listeners.add(listener)
  listener(entries)
  return () => listeners.delete(listener)
}
