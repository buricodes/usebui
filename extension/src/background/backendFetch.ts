import { getAuthHeaders } from '@/background/clerkAuth'
import {
  describeBackendError,
  errorFromException,
  makeBackendError,
  readErrorResponse,
} from '@/lib/backendError'
import type { BackendError, BackendResult } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import { BUI_BACKEND_URL } from '@/lib/env'

type BackendRequest = {
  method?: 'GET' | 'POST'
  json?: unknown
  form?: FormData
  signal?: AbortSignal
}

export async function backendResponse(
  scope: string,
  path: string,
  request: BackendRequest = {},
): Promise<BackendResult<Response>> {
  const headers: Record<string, string> = { ...(await getAuthHeaders()) }
  if (request.json !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    response = await fetch(`${BUI_BACKEND_URL}${path}`, {
      method: request.method ?? (request.json !== undefined || request.form ? 'POST' : 'GET'),
      headers,
      body: request.json !== undefined ? JSON.stringify(request.json) : request.form,
      signal: request.signal,
    })
  } catch (error) {
    return fail(scope, errorFromException(error, request.signal))
  }

  if (!response.ok) return fail(scope, await readErrorResponse(response))
  return { ok: true, data: response }
}

export async function backendJson<T>(
  scope: string,
  path: string,
  request: BackendRequest = {},
): Promise<BackendResult<T>> {
  const result = await backendResponse(scope, path, request)
  if (!result.ok) return result

  try {
    const envelope = await result.data.json()
    return { ok: true, data: envelope?.data as T }
  } catch (error) {
    return fail(
      scope,
      makeBackendError('internal', { detail: `unreadable response: ${String(error)}` }),
    )
  }
}

function fail(scope: string, error: BackendError): { ok: false; error: BackendError } {
  if (error.reason !== 'cancelled') pushDebugLogs([`[${scope}] ${describeBackendError(error)}`])
  return { ok: false, error }
}
