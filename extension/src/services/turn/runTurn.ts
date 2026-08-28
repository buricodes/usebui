import { pushDebugLogs } from '@/lib/debugLog'
import { getAuthHeaders } from '@/background/clerkAuth'

import { iterateSseEvents } from './sseStream'

export type TurnOutcome =
  | { kind: 'done'; totalSentences: number }
  | { kind: 'stage-error'; stage: 'stt' | 'llm'; message: string }
  | { kind: 'network-error' }
  | { kind: 'unauthorized' }
  | { kind: 'malformed-request' }
  | { kind: 'server-error' }

export async function runTurn(
  formData: FormData,
  backendUrl: string,
  onEvent: (event: string, data: unknown) => void,
  signal: AbortSignal,
): Promise<TurnOutcome> {
  const headers = await getAuthHeaders()

  let response: Response
  try {
    response = await fetch(`${backendUrl}/api/v1/turn`, {
      method: 'POST',
      body: formData,
      headers,
      signal,
    })
  } catch (error) {
    pushDebugLogs([
      `[turn] fetch failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return { kind: 'network-error' }
  }
  if (!response.ok || !response.body) {
    pushDebugLogs([`[turn] bad response: HTTP ${response.status}`])
    if (response.status === 401) return { kind: 'unauthorized' }
    if (response.status === 400) return { kind: 'malformed-request' }
    return { kind: 'server-error' }
  }

  let outcome: TurnOutcome = { kind: 'network-error' }

  try {
    for await (const { event, data } of iterateSseEvents(response.body)) {
      onEvent(event, data)

      if (event === 'done') {
        const { totalSentences } = data as { totalSentences: number }
        outcome = { kind: 'done', totalSentences }
      } else if (event === 'error') {
        const errorData = data as { stage: 'stt' | 'llm' | 'tts'; message: string }
        if (errorData.stage === 'stt' || errorData.stage === 'llm') {
          outcome = { kind: 'stage-error', stage: errorData.stage, message: errorData.message }
        }
      }
    }
  } catch (error) {
    pushDebugLogs([
      `[turn] stream read failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return { kind: 'network-error' }
  }

  return outcome
}
