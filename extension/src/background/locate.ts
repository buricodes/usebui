import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { describeException, errorFromCaught, mapResult } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import { BUI_LOCATE_MESSAGE } from '@/services/locate/protocol'
import type { LocateMessageRequest, LocateResult } from '@/services/locate/protocol'

import { captureViewport } from './annotateCapture'
import { backendJson } from './backendFetch'
import { onMessage } from './messaging'

async function locate(
  message: LocateMessageRequest,
  windowId: number,
): Promise<BackendResult<LocateResult | null>> {
  const image = await captureViewport(windowId)
  const { width, height } = image
  const result = await backendJson<Omit<LocateResult, 'width' | 'height'> | undefined>(
    'locate',
    '/api/v1/locate',
    {
      json: {
        ...message,
        image: arrayBufferToBase64(await image.blob.arrayBuffer()),
        width,
        height,
      },
    },
  )
  return mapResult(result, (data) => (data ? { ...data, width, height } : null))
}

export function registerLocateHandler() {
  onMessage<LocateMessageRequest>(BUI_LOCATE_MESSAGE, (message, sender) => {
    const windowId = sender.tab?.windowId
    if (windowId === undefined) return
    return locate(message, windowId).catch((error) => {
      pushDebugLogs([`[locate] failed: ${describeException(error)}`])
      return { ok: false, error: errorFromCaught('extension', error) }
    })
  })
}
