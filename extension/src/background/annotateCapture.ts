import { getAuthHeaders } from '@/background/clerkAuth'
import { ANNOTATE_IMAGE_MAX_EDGE, ANNOTATE_IMAGE_QUALITY } from '@/const/ai'
import { pushDebugLogs } from '@/lib/debugLog'
import { BUI_BACKEND_URL } from '@/lib/env'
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
import type { CaptureMetadata } from '@/types/annotation'

type CapturedImage = { blob: Blob; width: number; height: number }

const activeStreams = new Map<string, AbortController>()
const lastCaptureByTab = new Map<number, CapturedImage>()

async function captureViewport(windowId: number): Promise<CapturedImage> {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
    format: 'jpeg',
    quality: Math.round(ANNOTATE_IMAGE_QUALITY * 100),
  })
  const original = await (await fetch(dataUrl)).blob()
  const bitmap = await createImageBitmap(original)
  const scale = Math.min(1, ANNOTATE_IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  if (scale === 1) {
    const captured = { blob: original, width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return captured
  }

  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const canvas = new OffscreenCanvas(width, height)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: ANNOTATE_IMAGE_QUALITY })
  return { blob, width, height }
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
  }
  relay('capture', capture)

  const form = new FormData()
  form.append('question', message.question)
  form.append('context', message.context)
  form.append('imageWidth', String(image.width))
  form.append('imageHeight', String(image.height))
  form.append('image', image.blob, 'viewport.jpg')

  const response = await fetch(`${BUI_BACKEND_URL}/api/v1/annotate`, {
    method: 'POST',
    headers: await getAuthHeaders(),
    body: form,
    signal,
  })
  if (!response.ok || !response.body) {
    pushDebugLogs([`[annotate] request failed: HTTP ${response.status}`])
    relay('error', { message: `HTTP ${response.status}` })
    return
  }

  let firstStepMs: number | null = null
  let finished = false
  for await (const { event, data } of iterateSseEvents(response.body)) {
    if (event === 'step' && firstStepMs === null) {
      firstStepMs = Math.round(performance.now() - started)
    }
    if (event === 'step' || event === 'done' || event === 'error') relay(event, data)
    if (event === 'done' || event === 'error') finished = true
  }
  if (!finished) relay('error', { message: 'stream ended early' })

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
          pushDebugLogs([
            `[annotate] failed: ${error instanceof Error ? error.message : String(error)}`,
          ])
          relay('error', { message: error instanceof Error ? error.message : String(error) })
        })
        .finally(() => activeStreams.delete(message.annotateId))
      sendResponse(true)
      return undefined
    },
  )
}
