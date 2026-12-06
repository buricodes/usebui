import type { BackendResult } from '@/lib/backendError'
import type { MemoryList } from '@/types/api/models.generated'

export const BUI_LIST_MEMORIES_MESSAGE = 'bui/list-memories'
export const BUI_DELETE_MEMORY_MESSAGE = 'bui/delete-memory'

export type ListMemoriesRequest = { type: typeof BUI_LIST_MEMORIES_MESSAGE }
export type DeleteMemoryRequest = { type: typeof BUI_DELETE_MEMORY_MESSAGE; id: number }

export type ListMemoriesResponse = BackendResult<MemoryList>
export type DeleteMemoryResponse = BackendResult<unknown>
