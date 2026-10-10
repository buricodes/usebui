import { useCallback, useEffect, useRef, useState } from 'react'

import { deleteMemory, listMemories } from '@/services/memories/memoriesClient'
import type { Memory } from '@/types/api/models.generated'

const LOAD_FAILED = "Couldn't load what you saved. Open Bui again to retry."
const FORGET_FAILED = "Couldn't forget that just now. Try again."

export function useMemories(shown: boolean) {
  const [memories, setMemories] = useState<Memory[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const latest = useRef(0)
  const apply = useCallback((request: number, list: Memory[] | null, forgetFailed: boolean) => {
    if (request !== latest.current) return
    if (list) setMemories(list)
    setProblem(forgetFailed ? FORGET_FAILED : list ? null : LOAD_FAILED)
  }, [])
  const load = useCallback(
    (forgetFailed = false) => {
      const request = ++latest.current
      void listMemories().then((list) => apply(request, list, forgetFailed))
    },
    [apply],
  )
  const refresh = useCallback(() => load(), [load])

  useEffect(() => {
    if (shown) refresh()
  }, [shown, refresh])

  return {
    memories,
    problem,
    refresh,
    forget: (id: number) => {
      setMemories((current) => current?.filter((memory) => memory.id !== id) ?? null)
      void deleteMemory(id).then((ok) => load(!ok))
    },
  }
}
