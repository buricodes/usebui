import type { Body } from '@/types/api/response.generated'
import { getAuthHeaders } from '@/background/clerkAuth'
import { errorFromException, makeBackendError, readErrorResponse } from '@/lib/backendError'
import type { BackendError, BackendResult } from '@/lib/backendError'
import { BUI_BACKEND_URL } from '@/lib/env'

type BackendRequest = {
  method?: 'GET' | 'POST' | 'DELETE'
  json?: unknown
  form?: FormData
  signal?: AbortSignal
}

export async function backendResponse(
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
    return fail(errorFromException(error, request.signal))
  }

  if (!response.ok) return fail(await readErrorResponse(response))
  return { ok: true, data: response }
}

export async function backendJson<T>(
  path: string,
  request: BackendRequest = {},
): Promise<BackendResult<T>> {
  const result = await backendResponse(path, request)
  if (!result.ok) return result

  try {
    const envelope = (await result.data.json()) as Body | null
    return { ok: true, data: envelope?.data as T }
  } catch (error) {
    return fail(makeBackendError('internal', { detail: `unreadable response: ${String(error)}` }))
  }
}

function fail(error: BackendError): { ok: false; error: BackendError } {
  return { ok: false, error }
}
