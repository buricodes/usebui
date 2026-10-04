import { IS_DEVELOPMENT } from '@/lib/env'
import { notify } from '@/messaging'

import { BUI_TRACE_MESSAGE } from './protocol'

export function traceJev(taskId: string, event: string, text: string): void {
  if (!IS_DEVELOPMENT) return
  notify({ type: BUI_TRACE_MESSAGE, taskId, event, text })
}
