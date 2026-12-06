import type { Point } from '@/lib/geometry'
import { sendMessage } from '@/messaging'

import { BUI_GESTURE_PICTURE_MESSAGE } from './protocol'
import type { GestureArea, GesturePictures } from './protocol'

const MAX_PATH_POINTS = 64

function thinned(path: Point[]): Point[] {
  if (path.length <= MAX_PATH_POINTS) return path
  const step = (path.length - 1) / (MAX_PATH_POINTS - 1)
  return Array.from({ length: MAX_PATH_POINTS }, (_, i) => path[Math.round(i * step)]!)
}

export async function requestGesturePictures(
  area: GestureArea,
  path: Point[],
): Promise<GesturePictures | null> {
  try {
    const pictures = await sendMessage({
      type: BUI_GESTURE_PICTURE_MESSAGE,
      area,
      path: thinned(path).map(({ x, y }) => ({ x, y })),
      viewport: { width: window.innerWidth, height: window.innerHeight },
    })
    return pictures ?? null
  } catch {
    return null
  }
}
