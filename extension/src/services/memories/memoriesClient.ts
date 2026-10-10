import { trySend } from '@/messaging'
import type { Memory } from '@/types/api/models.generated'

import { BUI_DELETE_MEMORY_MESSAGE, BUI_LIST_MEMORIES_MESSAGE } from './protocol'

export async function listMemories(): Promise<Memory[] | null> {
  const result = await trySend({ type: BUI_LIST_MEMORIES_MESSAGE })
  return result?.ok ? (result.data?.memories ?? []) : null
}

export async function deleteMemory(id: number): Promise<boolean> {
  const result = await trySend({ type: BUI_DELETE_MEMORY_MESSAGE, id })
  return result?.ok ?? false
}
