import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { errorFromCaught, mapResult } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { BUI_LOCATE_MESSAGE } from '@/services/locate/protocol'
import type { LocateMessageRequest, LocateResult } from '@/services/locate/protocol'
import { listen } from '@/messaging'

import { captureViewport } from './annotateCapture'
import { backendJson } from './backendFetch'

async function locate(
  message: LocateMessageRequest,
  windowId: number,
): Promise<BackendResult<LocateResult | null>> {
  const image = await captureViewport(windowId)
  const { width, height } = image
  const result = await backendJson<Omit<LocateResult, 'width' | 'height'> | undefined>(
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
  listen(BUI_LOCATE_MESSAGE, (message, sender) => {
    const windowId = sender.tab?.windowId
    if (windowId === undefined) return
    return locate(message, windowId).catch((error) => {
      return { ok: false, error: errorFromCaught('extension', error) }
    })
  })
}
