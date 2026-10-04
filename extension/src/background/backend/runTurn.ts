import { backendResponse } from '@/background/backendFetch'
import { errorFromException, makeBackendError, parseBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { parseTurnEvent } from '@/services/turn/turnEvents'
import type { TurnEvent } from '@/services/turn/turnEvents'

import { iterateSseEvents } from './sseStream'

type TurnOutcome =
  { kind: 'done'; totalSentences: number } | { kind: 'failed'; error: BackendError }

const DROPPED_MESSAGE = 'The connection dropped before I could finish. Mind trying again?'

export async function runTurn(
  formData: FormData,
  onEvent: (event: TurnEvent) => void,
  signal: AbortSignal,
): Promise<TurnOutcome> {
  const result = await backendResponse('/api/v1/turn', { form: formData, signal })
  if (!result.ok) return { kind: 'failed', error: result.error }
  if (!result.data.body) {
    return { kind: 'failed', error: makeBackendError('internal', { detail: 'empty turn stream' }) }
  }

  let fatal: BackendError | null = null

  try {
    for await (const { event, data } of iterateSseEvents(result.data.body)) {
      const parsed = parseTurnEvent(event, data)
      if (!parsed) continue
      onEvent(parsed)

      if (parsed.event === 'done')
        return { kind: 'done', totalSentences: parsed.data.totalSentences }
      if (parsed.event === 'error') {
        const error = parseBackendError(parsed.data)
        if (error.stage === 'stt') fatal = error
      }
    }
  } catch (error) {
    const failure = errorFromException(error, signal)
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
