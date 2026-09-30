export type BackendErrorReason =
  | 'unauthorized'
  | 'invalid_request'
  | 'not_found'
  | 'conflict'
  | 'too_large'
  | 'out_of_credits'
  | 'rate_limited'
  | 'upstream_auth'
  | 'busy'
  | 'timeout'
  | 'upstream_unavailable'
  | 'cancelled'
  | 'internal'
  | 'network'
  | 'extension'
  | 'microphone'

export type BackendError = {
  reason: BackendErrorReason
  message: string
  retryable: boolean
  provider?: string
  detail?: string
  status?: number
  stage?: string
}

export type BackendResult<T> = { ok: true; data: T } | { ok: false; error: BackendError }

const FALLBACK_MESSAGE = 'Something went wrong on my side. Mind trying that again?'

const MESSAGES_BY_REASON: Partial<Record<BackendErrorReason, string>> = {
  unauthorized: "You're signed out. Sign in to keep using Bui.",
  network: "I can't reach my server right now. Check your connection and try again.",
  extension: 'I lost touch with my background worker. Reload the page and try again.',
  cancelled: 'That request was cancelled.',
}

const REASONS_BY_STATUS: Record<number, BackendErrorReason> = {
  400: 'invalid_request',
  401: 'unauthorized',
  404: 'not_found',
  409: 'conflict',
  413: 'too_large',
  429: 'busy',
  503: 'upstream_unavailable',
  504: 'timeout',
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined
}

export function isBackendError(value: unknown): value is BackendError {
  return isRecord(value) && typeof value.reason === 'string' && typeof value.message === 'string'
}

export function makeBackendError(
  reason: BackendErrorReason,
  extra: Partial<Omit<BackendError, 'reason'>> = {},
): BackendError {
  return {
    ...extra,
    reason,
    message: extra.message ?? MESSAGES_BY_REASON[reason] ?? FALLBACK_MESSAGE,
    retryable: extra.retryable ?? reason !== 'unauthorized',
  }
}

export function errorFromCaught(reason: BackendErrorReason, error: unknown): BackendError {
  return makeBackendError(reason, { detail: describeException(error) })
}

export function mapResult<T, U>(result: BackendResult<T>, map: (data: T) => U): BackendResult<U> {
  return result.ok ? { ok: true, data: map(result.data) } : result
}

export function parseBackendError(payload: unknown, status?: number): BackendError {
  const body = isRecord(payload) ? payload : {}
  const info = isRecord(body.error) ? body.error : body
  const statusReason = status !== undefined ? REASONS_BY_STATUS[status] : undefined
  const classified = asString(info.reason) as BackendErrorReason | undefined
  const reason = classified ?? statusReason ?? 'internal'
  const fallback = MESSAGES_BY_REASON[reason] ?? FALLBACK_MESSAGE
  return makeBackendError(reason, {
    message: classified ? (asString(body.message) ?? fallback) : fallback,
    retryable: typeof info.retryable === 'boolean' ? info.retryable : undefined,
    provider: asString(info.provider),
    detail: asString(info.detail) ?? (classified ? undefined : asString(body.message)),
    stage: asString(body.stage),
    status,
  })
}

export async function readErrorResponse(response: Response): Promise<BackendError> {
  const payload = await response.json().catch(() => null)
  return parseBackendError(payload, response.status)
}

export function errorFromException(error: unknown, signal?: AbortSignal): BackendError {
  const aborted = signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')
  return makeBackendError(aborted ? 'cancelled' : 'network', { detail: describeException(error) })
}

export function describeException(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function describeBackendError(error: BackendError): string {
  const where = [error.stage, error.provider].filter(Boolean).join('/')
  return `${error.reason}${where ? ` (${where})` : ''}${error.detail ? `: ${error.detail}` : ''}`
}

export function isNonFatalStageError(payload: unknown): boolean {
  return isRecord(payload) && payload.stage === 'tts'
}

export function isVoiceOutage(error: BackendError): boolean {
  return (
    error.provider === 'elevenlabs' &&
    (error.reason === 'out_of_credits' ||
      error.reason === 'upstream_auth' ||
      error.reason === 'upstream_unavailable' ||
      error.reason === 'rate_limited')
  )
}
