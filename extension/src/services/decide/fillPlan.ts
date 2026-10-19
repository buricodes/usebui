import { requestFromBackground } from '@/lib/backgroundRequest'
import type { BackendResult } from '@/lib/backendError'
import type { FillPlanEntry, FillPlanRequest } from '@/types/api/models.generated'

import { BUI_FILL_PLAN_MESSAGE } from './protocol'

export async function requestFillPlan(
  request: FillPlanRequest,
): Promise<BackendResult<FillPlanEntry[]>> {
  const result = await requestFromBackground({ type: BUI_FILL_PLAN_MESSAGE, ...request })
  if (!result.ok) return result
  return { ok: true, data: result.data?.fills ?? [] }
}
