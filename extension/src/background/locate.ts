import { pushDebugLogs } from '@/lib/debugLog'
import { describeException, makeBackendError } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { BUI_LOCATE_MESSAGE } from '@/services/locate/protocol'
import type { LocateMessageRequest, LocateResult } from '@/services/locate/protocol'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'

import { captureViewport } from './annotateCapture'
import { backendJson } from './backendFetch'

async function locate(
  message: LocateMessageRequest,
  windowId: number,
): Promise<BackendResult<LocateResult | null>> {
  const image = await captureViewport(windowId)
  const result = await backendJson<Omit<LocateResult, 'width' | 'height'> | undefined>(
    'locate',
    '/api/v1/locate',
    {
      json: {
        goal: message.goal,
        userWords: message.userWords,
        steps: message.steps,
        image: arrayBufferToBase64(await image.blob.arrayBuffer()),
        width: image.width,
        height: image.height,
      },
    },
  )
  if (!result.ok) return result
  return {
    ok: true,
    data: result.data ? { ...result.data, width: image.width, height: image.height } : null,
  }
}

export function registerLocateHandler() {
  chrome.runtime.onMessage.addListener((message: LocateMessageRequest, sender, sendResponse) => {
    if (message?.type !== BUI_LOCATE_MESSAGE) return undefined
    const windowId = sender.tab?.windowId
    if (windowId === undefined) return undefined
    locate(message, windowId)
      .then(sendResponse)
      .catch((error) => {
        pushDebugLogs([`[locate] failed: ${describeException(error)}`])
        sendResponse({
          ok: false,
          error: makeBackendError('extension', { detail: describeException(error) }),
        })
      })
    return true
  })
}
