import { errorFromCaught, makeBackendError } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { sendMessage } from '@/messaging'
import type { AnyRequest, MessageType, ResponseOf } from '@/messaging'

type BackendMessageType = {
  [K in MessageType]: ResponseOf<K> extends BackendResult<unknown> ? K : never
}[MessageType]

type BackendRequest = Extract<AnyRequest, { type: BackendMessageType }>

function isBackendResult(value: unknown): value is BackendResult<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { ok?: unknown }).ok === 'boolean'
  )
}

export async function requestFromBackground<M extends BackendRequest>(
  message: M,
): Promise<ResponseOf<M['type']> | BackendResult<never>> {
  try {
    const response: unknown = await sendMessage(message)
    if (isBackendResult(response)) return response as ResponseOf<M['type']>
    return {
      ok: false,
      error: makeBackendError('extension', { detail: 'no response from background' }),
    }
  } catch (error) {
    return { ok: false, error: errorFromCaught('extension', error) }
  }
}
