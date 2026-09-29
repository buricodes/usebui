import { ANNOTATE_IMAGE_MAX_EDGE, ANNOTATE_IMAGE_QUALITY } from '@/const/ai'
import {
  describeException,
  isNonFatalStageError,
  makeBackendError,
  parseBackendError,
} from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import {
  BUI_ANNOTATE_ABORT_MESSAGE,
  BUI_ANNOTATE_EVENT_MESSAGE,
  BUI_ANNOTATE_MESSAGE,
} from '@/services/annotate'
import type {
  AnnotateAbortRequest,
  AnnotateEventMessage,
  AnnotateMessageRequest,
} from '@/services/annotate'
import { iterateSseEvents } from '@/services/turn/sseStream'

import { backendResponse } from './backendFetch'
import type { CaptureMetadata, LuminanceGrid } from '@/types/annotation'

type CapturedImage = { blob: Blob; width: number; height: number; luminance: LuminanceGrid }

const LUMINANCE_COLS = 48

function channel(c: number): number {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function luminanceGrid(bitmap: ImageBitmap): LuminanceGrid {
  const cols = LUMINANCE_COLS
  const rows = Math.max(1, Math.round((cols * bitmap.height) / bitmap.width))
  const canvas = new OffscreenCanvas(cols, rows)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(bitmap, 0, 0, cols, rows)
  const { data } = context.getImageData(0, 0, cols, rows)
  const values: number[] = []
  for (let i = 0; i < data.length; i += 4) {
    const l =
      0.2126 * channel(data[i]!) + 0.7152 * channel(data[i + 1]!) + 0.0722 * channel(data[i + 2]!)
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
  relay: (event: AnnotateEventMessage['event'], data: unknown) => void,
  signal: AbortSignal,
) {
  const started = performance.now()
  const stored = message.reuseCapture ? lastCaptureByTab.get(tabId) : undefined
  const image = stored ?? (await captureViewport(windowId))
  if (!stored) lastCaptureByTab.set(tabId, image)
  const captureMs = Math.round(performance.now() - started)
  const capture: CaptureMetadata = {
    ...message.viewport,
    imageWidth: image.width,
    imageHeight: image.height,
    reused: Boolean(stored),
    luminance: image.luminance,
  }
  relay('capture', capture)

  const form = new FormData()
  form.append('question', message.question)
  form.append('context', message.context)
  form.append('imageWidth', String(image.width))
  form.append('imageHeight', String(image.height))
  form.append('image', image.blob, 'viewport.jpg')

  const result = await backendResponse('annotate', '/api/v1/annotate', { form, signal })
  if (!result.ok) {
    if (result.error.reason !== 'cancelled') relay('error', result.error)
    return
  }
  const response = result.data
  if (!response.body) {
    relay('error', makeBackendError('internal', { detail: 'empty annotate stream' }))
    return
  }

  let firstStepMs: number | null = null
  let finished = false
  for await (const { event, data } of iterateSseEvents(response.body)) {
    if (event === 'step' && firstStepMs === null) {
      firstStepMs = Math.round(performance.now() - started)
    }
    if (event === 'step' || event === 'done') relay(event, data)
    if (event === 'error') relay(event, parseBackendError(data))
    if (event === 'done' || (event === 'error' && !isNonFatalStageError(data))) finished = true
    if (event === '__malformed__') pushDebugLogs([`[annotate] malformed event: ${String(data)}`])
  }
  if (!finished && !signal.aborted) {
    relay('error', makeBackendError('network', { detail: 'annotate stream ended early' }))
  }

  pushDebugLogs([
    `[annotate] ${image.width}x${image.height} ${Math.round(image.blob.size / 1024)}KB, ${stored ? 'reused capture' : `capture ${captureMs}ms`}, first step ${firstStepMs ?? '-'}ms, total ${Math.round(performance.now() - started)}ms`,
  ])
}

export function registerAnnotateHandler() {
  chrome.tabs.onRemoved.addListener((tabId) => lastCaptureByTab.delete(tabId))
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url || change.status === 'loading') lastCaptureByTab.delete(tabId)
  })

  chrome.runtime.onMessage.addListener(
    (message: AnnotateMessageRequest | AnnotateAbortRequest, sender, sendResponse) => {
      if (message?.type === BUI_ANNOTATE_ABORT_MESSAGE) {
        activeStreams.get(message.annotateId)?.abort()
        activeStreams.delete(message.annotateId)
        return undefined
      }
      if (message?.type !== BUI_ANNOTATE_MESSAGE) return undefined

      const tabId = sender.tab?.id
      const windowId = sender.tab?.windowId
      if (tabId === undefined || windowId === undefined) {
        sendResponse(false)
        return undefined
      }

      const controller = new AbortController()
      activeStreams.set(message.annotateId, controller)
      const relay = (event: AnnotateEventMessage['event'], data: unknown) => {
        const payload: AnnotateEventMessage = {
          type: BUI_ANNOTATE_EVENT_MESSAGE,
          annotateId: message.annotateId,
          event,
          data,
        }
        chrome.tabs.sendMessage(tabId, payload).catch(() => {})
      }

      streamAnnotate(message, tabId, windowId, relay, controller.signal)
        .catch((error) => {
          if (controller.signal.aborted) return
          pushDebugLogs([`[annotate] failed: ${describeException(error)}`])
          relay('error', makeBackendError('internal', { detail: describeException(error) }))
        })
        .finally(() => activeStreams.delete(message.annotateId))
      sendResponse(true)
      return undefined
    },
  )
}
