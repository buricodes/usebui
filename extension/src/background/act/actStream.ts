import { backendResponse } from '@/background/backendFetch'
import { errorFromException, makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { parseActEvent } from '@/services/act/actEvents'
import type { ActStreamEvent } from '@/services/act/actEvents'
import type { ActRequest } from '@/types/api/models.generated'

import { iterateSseEvents } from '../backend/sseStream'

export async function streamAct(
  request: ActRequest,
  onEvent: (event: ActStreamEvent) => void,
  signal: AbortSignal,
): Promise<BackendError | null> {
  const result = await backendResponse('/api/v1/act', { json: request, signal })
  if (!result.ok) return result.error
  if (!result.data.body) return makeBackendError('internal', { detail: 'empty act stream' })
  try {
    for await (const { event, data } of iterateSseEvents(result.data.body)) {
      const parsed = parseActEvent(event, data)
      if (parsed) onEvent(parsed)
    }
  } catch (error) {
    return errorFromException(error, signal)
  }
  return signal.aborted ? makeBackendError('cancelled') : null
}
