import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { scaledToWidth } from '@/lib/geometry'
import { isBlankShot, PROBE_SIZE } from '@/execution/fast/blankShot'
import { TIMED_OUT, withTimeout } from '@/lib/timing'
import type { ShotSize } from '@/services/act/protocol'

import { captureHeldTab } from '../trustedInput/session'
import { whileBuiHidden } from './tabBridge'

const MAX_WIDTH = 1280
const QUALITY = 0.7
const SHOT_TIMEOUT_MS = 5000

type Screenshot = { b64: string } & ShotSize

function base64Of(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(',') + 1)
}

function painted(bitmap: ImageBitmap): boolean {
  const probe = new OffscreenCanvas(PROBE_SIZE, PROBE_SIZE).getContext('2d')
  if (!probe) return true
  probe.drawImage(bitmap, 0, 0, PROBE_SIZE, PROBE_SIZE)
  return !isBlankShot(probe.getImageData(0, 0, PROBE_SIZE, PROBE_SIZE).data)
}

async function downscaled(dataUrl: string): Promise<Screenshot | undefined> {
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob())
  if (!painted(bitmap)) {
    bitmap.close()
    return undefined
  }
  const size = scaledToWidth(bitmap.width, bitmap.height, MAX_WIDTH)
  if (size.width === bitmap.width) {
    bitmap.close()
    return { b64: base64Of(dataUrl), ...size }
  }
  const canvas = new OffscreenCanvas(size.width, size.height)
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
  return { b64: arrayBufferToBase64(await blob.arrayBuffer()), ...size }
}

export async function captureScreenshot(tabId: number): Promise<Screenshot | undefined> {
  try {
    const tab = await chrome.tabs.get(tabId)
    if (!tab.active) return undefined
    const capture = whileBuiHidden(tabId, () =>
      chrome.tabs.captureVisibleTab(tab.windowId, {
        format: 'jpeg',
        quality: Math.round(QUALITY * 100),
      }),
    )
    const dataUrl = await withTimeout(capture, SHOT_TIMEOUT_MS)
    return dataUrl === TIMED_OUT ? undefined : await downscaled(dataUrl)
  } catch {
    return undefined
  }
}

export async function captureHiddenTab(tabId: number): Promise<Screenshot | undefined> {
  try {
    const dataUrl = await withTimeout(captureHeldTab(tabId), SHOT_TIMEOUT_MS)
    return dataUrl === TIMED_OUT || !dataUrl ? undefined : await downscaled(dataUrl)
  } catch {
    return undefined
  }
}
