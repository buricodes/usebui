import type { TraceRequest } from '@/types/api/models.generated'

export const BUI_TRACE_MESSAGE = 'bui/trace-message'

export type TraceMessageRequest = TraceRequest & { type: typeof BUI_TRACE_MESSAGE }
