import { describeException, makeBackendError } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'

function isBackendResult<T>(value: unknown): value is BackendResult<T> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { ok?: unknown }).ok === 'boolean'
  )
}

export async function requestFromBackground<T>(message: unknown): Promise<BackendResult<T>> {
  try {
    const response: unknown = await chrome.runtime.sendMessage(message)
    if (isBackendResult<T>(response)) return response
    return {
      ok: false,
      error: makeBackendError('extension', { detail: 'no response from background' }),
    }
  } catch (error) {
    return { ok: false, error: makeBackendError('extension', { detail: describeException(error) }) }
  }
}
