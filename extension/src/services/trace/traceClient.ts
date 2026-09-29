import { BUI_TRACE_MESSAGE } from './protocol'
import type { TraceMessageRequest } from './protocol'

export function traceJev(taskId: string, event: string, text: string): void {
  const request: TraceMessageRequest = { type: BUI_TRACE_MESSAGE, taskId, event, text }
  chrome.runtime.sendMessage(request).catch(() => {})
}
