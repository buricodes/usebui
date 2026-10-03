import type { AnnotatePayload } from '@/types/api/models.generated'
import { parseAnnotateStreamEvent } from '@/services/annotate/annotateEvents'
import type { AnnotateEvent } from '@/services/annotate/annotateEvents'
import { listen, notifyTab } from '@/messaging'
import { ANNOTATE_IMAGE_MAX_EDGE, ANNOTATE_IMAGE_QUALITY } from '@/const/ai'
import { errorFromCaught, isNonFatalStageError, makeBackendError } from '@/lib/backendError'
import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
} from '@/services/annotate'
import type { AnnotateMessageRequest } from '@/services/annotate'
import { relativeLuminance } from '@/lib/colour'
import { iterateSseEvents } from '@/background/backend/sseStream'
import type { CaptureMetadata, LuminanceGrid } from '@/types/annotation'

import { backendResponse } from './backendFetch'

type CapturedImage = { blob: Blob; width: number; height: number; luminance: LuminanceGrid }

const LUMINANCE_COLS = 48

function luminanceGrid(bitmap: ImageBitmap): LuminanceGrid {
  const cols = LUMINANCE_COLS
  const rows = Math.max(1, Math.round((cols * bitmap.height) / bitmap.width))
  const canvas = new OffscreenCanvas(cols, rows)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0, cols, rows)
  const { data } = context.getImageData(0, 0, cols, rows)
  const values: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    const l = relativeLuminance(data[i]!, data[i + 1]!, data[i + 2]!)
    values.push(Math.round(l * 1000))
  }
  return { cols, rows, values }
}

const activeStreams = new Map<string, AbortController>()
const lastCaptureByTab = new Map<number, CapturedImage>()

export async function captureViewport(windowId: number): Promise<CapturedImage> {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
    format: 'jpeg',
    quality: Math.round(ANNOTATE_IMAGE_QUALITY * 100),
  })
  const original = await (await fetch(dataUrl)).blob()
  const bitmap = await createImageBitmap(original)
  const luminance = luminanceGrid(bitmap)
  const scale = Math.min(1, ANNOTATE_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1) {
    const captured = { blob: original, width: bitmap.width, height: bitmap.height, luminance }
    bitmap.close()
    return captured
  }

  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: ANNOTATE_IMAGE_QUALITY })
  return { blob, width, height, luminance }
}

async function streamAnnotate(
  message: AnnotateMessageRequest,
  tabId: number,
  windowId: number,
  relay: (event: AnnotateEvent) => void,
  signal: AbortSignal,
) {
  const stored = message.reuseCapture ? lastCaptureByTab.get(tabId) : undefined
  const image = stored ?? (await captureViewport(windowId))
  if (!stored) lastCaptureByTab.set(tabId, image)
  const capture: CaptureMetadata = {
    ...message.viewport,
    imageWidth: image.width,
    imageHeight: image.height,
    reused: Boolean(stored),
    luminance: image.luminance,
  }
  relay({ event: 'capture', data: capture })

  const payload: AnnotatePayload = {
    question: message.question,
    context: message.context,
    imageWidth: image.width,
    imageHeight: image.height,
  }
  const form = new FormData()
  form.append('payload', JSON.stringify(payload))
  form.append('image', image.blob, 'viewport.jpg')

  const result = await backendResponse('/api/v1/annotate', { form, signal })
  if (!result.ok) {
    if (result.error.reason !== 'cancelled') relay({ event: 'error', data: result.error })
    return
  }
  const response = result.data
  if (!response.body) {
    relay({
      event: 'error',
      data: makeBackendError('internal', { detail: 'empty annotate stream' }),
    })
    return
  }

  let finished = false
  for await (const { event, data } of iterateSseEvents(response.body)) {
    const parsed = parseAnnotateStreamEvent(event, data)
    if (!parsed) continue
    relay(parsed)
    if (parsed.event === 'done') finished = true
    if (parsed.event === 'error' && !isNonFatalStageError(parsed.data)) finished = true
  }
  if (!finished && !signal.aborted) {
    relay({
      event: 'error',
      data: makeBackendError('network', { detail: 'annotate stream ended early' }),
    })
  }
}

export function registerAnnotateHandler() {
  chrome.tabs.onRemoved.addListener((tabId) => lastCaptureByTab.delete(tabId))
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url || change.status === 'loading') lastCaptureByTab.delete(tabId)
  })

  listen(BUI_ANNOTATE_ABORT_MESSAGE, (message) => {
    activeStreams.get(message.annotateId)?.abort()
    activeStreams.delete(message.annotateId)
    return undefined
  })

  listen(BUI_ANNOTATE_MESSAGE, (message, sender) => {
    const tabId = sender.tab?.id
    const windowId = sender.tab?.windowId
    if (tabId === undefined || windowId === undefined) return false

    const controller = new AbortController()
    activeStreams.set(message.annotateId, controller)
    const relay = (event: AnnotateEvent) => {
      notifyTab(tabId, {
        type: BUI_ANNOTATE_EVENT_MESSAGE,
        annotateId: message.annotateId,
        ...event,
      })
    }

    streamAnnotate(message, tabId, windowId, relay, controller.signal)
      .catch((error) => {
        if (controller.signal.aborted) return
        relay({ event: 'error', data: errorFromCaught('internal', error) })
      })
      .finally(() => activeStreams.delete(message.annotateId))
    return true
  })
}
