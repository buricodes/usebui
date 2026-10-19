import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'
import type { TaskStepsRequest } from '@/types/api/models.generated'

import { BUI_TASK_STEPS_MESSAGE } from './protocol'

export async function requestTaskSteps(
  request: TaskStepsRequest,
): Promise<BackendResult<string[]>> {
  const result = await requestFromBackground({ type: BUI_TASK_STEPS_MESSAGE, ...request })
  if (!result.ok) return result
  return { ok: true, data: result.data?.steps ?? [] }
}
