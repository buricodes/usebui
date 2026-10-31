import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { clamp } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'
import { listen } from '@/messaging'
import { BUI_GESTURE_PICTURE_MESSAGE } from '@/services/gesture/protocol'
import type {
  GestureArea,
  GesturePictureRequest,
  GesturePictures,
} from '@/services/gesture/protocol'

const MAX_EDGE = 1024
const QUALITY = 0.85
const MIN_CLOSE_UP_HALF = 120
const CLOSE_UP_MARGIN = 1.3
const OUTLINE_COLOUR = '#ff00d4'
const OUTLINE_WIDTH = 3
const POINT_RING_RADIUS = 18

type Crop = { x: number; y: number; width: number; height: number }

export function closeUpCrop(area: GestureArea, viewport: GesturePictureRequest['viewport']): Crop {
  const half = Math.max(
    MIN_CLOSE_UP_HALF,
    (Math.max(area.width, area.height) / 2) * CLOSE_UP_MARGIN,
  )
  const centreX = area.left + area.width / 2
  const centreY = area.top + area.height / 2
  const left = clamp(centreX - half, 0, viewport.width)
  const top = clamp(centreY - half, 0, viewport.height)
  const right = clamp(centreX + half, 0, viewport.width)
  const bottom = clamp(centreY + half, 0, viewport.height)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

async function encode(canvas: OffscreenCanvas): Promise<string> {
  const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: QUALITY })
  return arrayBufferToBase64(await blob.arrayBuffer())
}

function fitted(width: number, height: number) {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

async function drawCloseUp(bitmap: ImageBitmap, crop: Crop, ratio: number): Promise<string> {
  const size = fitted(crop.width * ratio, crop.height * ratio)
  const canvas = new OffscreenCanvas(size.width, size.height)
  canvas
    .getContext('2d')!
    .drawImage(
      bitmap,
      crop.x * ratio,
      crop.y * ratio,
      crop.width * ratio,
      crop.height * ratio,
      0,
      0,
      size.width,
      size.height,
    )
  return encode(canvas)
}

function strokeOutline(context: OffscreenCanvasRenderingContext2D, path: Point[], scale: number) {
  context.strokeStyle = OUTLINE_COLOUR
  context.lineWidth = OUTLINE_WIDTH
  context.lineJoin = 'round'
  context.beginPath()
  if (path.length === 1) {
    context.arc(path[0]!.x * scale, path[0]!.y * scale, POINT_RING_RADIUS, 0, Math.PI * 2)
  } else {
    path.forEach(({ x, y }, i) =>
      i === 0 ? context.moveTo(x * scale, y * scale) : context.lineTo(x * scale, y * scale),
    )
  }
  context.stroke()
}

async function drawOverview(
  bitmap: ImageBitmap,
  path: Point[],
  viewportWidth: number,
): Promise<string> {
  const size = fitted(bitmap.width, bitmap.height)
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  strokeOutline(context, path, size.width / viewportWidth)
  return encode(canvas)
}

export async function captureGesturePictures(
  request: GesturePictureRequest,
  windowId: number,
): Promise<GesturePictures | null> {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 92 })
  const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob())
  try {
    const ratio = bitmap.width / request.viewport.width
    const crop = closeUpCrop(request.area, request.viewport)
    return {
      closeUp: await drawCloseUp(bitmap, crop, ratio),
      overview: await drawOverview(bitmap, request.path, request.viewport.width),
    }
  } finally {
    bitmap.close()
  }
}

export function registerGesturePictureHandler() {
  listen(BUI_GESTURE_PICTURE_MESSAGE, (request, sender) => {
    const windowId = sender.tab?.windowId
    if (windowId === undefined) return null
    return captureGesturePictures(request, windowId).catch(() => null)
  })
}
