export const BUI_TRACE_MESSAGE = 'bui/trace-message'

export type TraceMessageRequest = {
  type: typeof BUI_TRACE_MESSAGE
  taskId: string
  event: string
  text: string
}
