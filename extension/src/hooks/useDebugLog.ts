import { useEffect, useState } from 'react'

import { subscribeToDebugLogs } from '@/lib/debugLog'
import type { DebugLogEntry } from '@/lib/debugLog'

export function useDebugLog(): DebugLogEntry[] {
  const [entries, setEntries] = useState<DebugLogEntry[]>([])

  useEffect(() => subscribeToDebugLogs(setEntries), [])

  return entries
}
