import { backendResponse } from '@/background/backendFetch'
import { errorFromException, makeBackendError, parseBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'

import { iterateSseEvents } from './sseStream'

export type TurnOutcome =
  { kind: 'done'; totalSentences: number } | { kind: 'failed'; error: BackendError }

const DROPPED_MESSAGE = 'The connection dropped before I could finish. Mind trying again?'

export async function runTurn(
  formData: FormData,
  onEvent: (event: string, data: unknown) => void,
  signal: AbortSignal,
): Promise<TurnOutcome> {
  const result = await backendResponse('turn', '/api/v1/turn', { form: formData, signal })
  if (!result.ok) return { kind: 'failed', error: result.error }
  if (!result.data.body) {
    return { kind: 'failed', error: makeBackendError('internal', { detail: 'empty turn stream' }) }
  }

  let fatal: BackendError | null = null

  try {
    for await (const { event, data } of iterateSseEvents(result.data.body)) {
      onEvent(event, data)

      if (event === 'done') {
        const { totalSentences } = data as { totalSentences: number }
        return { kind: 'done', totalSentences }
      }
      if (event === 'error') {
        const error = parseBackendError(data)
        if (error.stage === 'stt') fatal = error
      }
    }
  } catch (error) {
    const failure = errorFromException(error, signal)
    if (failure.reason !== 'cancelled')
      pushDebugLogs([`[turn] stream read failed: ${failure.detail}`])
    return { kind: 'failed', error: { ...failure, message: DROPPED_MESSAGE } }
  }

  if (signal.aborted) return { kind: 'failed', error: makeBackendError('cancelled') }
  return {
    kind: 'failed',
    error:
      fatal ??
      makeBackendError('network', {
        message: DROPPED_MESSAGE,
        detail: 'stream ended without done',
      }),
  }
}
