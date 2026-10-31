import type { Point } from '@/lib/geometry'

export const BUI_GESTURE_PICTURE_MESSAGE = 'bui/gesture-picture-message'

export type GestureArea = { left: number; top: number; width: number; height: number }

export type GesturePictureRequest = {
  type: typeof BUI_GESTURE_PICTURE_MESSAGE
  area: GestureArea
  path: Point[]
  viewport: { width: number; height: number }
}

export type GesturePictures = { closeUp: string; overview: string }
