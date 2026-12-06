import { childFrameOf, frameOffset } from '@/browser/dom/frames'
import type { Point } from '@/lib/geometry'

const FRAME_POINTER = 'bui-frame-pointer'

export type FramePointer = ({ kind: 'move' } & Point) | { kind: 'leave' }

type FramePointerMessage = { type: typeof FRAME_POINTER; pointer: FramePointer }

function isFramePointerMessage(data: unknown): data is FramePointerMessage {
  if (typeof data !== 'object' || data === null) return false
  const message = data as Partial<FramePointerMessage>
  if (message.type !== FRAME_POINTER || !message.pointer) return false
  const { pointer } = message
  if (pointer.kind === 'leave') return true
  return pointer.kind === 'move' && Number.isFinite(pointer.x) && Number.isFinite(pointer.y)
}

export function pointerFromChildFrame(event: MessageEvent): FramePointer | null {
  if (!isFramePointerMessage(event.data)) return null
  const frame = childFrameOf(event.source)
  if (!frame) return null
  const { pointer } = event.data
  if (pointer.kind === 'leave') return pointer
  const offset = frameOffset(frame)
  return { kind: 'move', x: pointer.x + offset.x, y: pointer.y + offset.y }
}

export function sendToParentFrame(pointer: FramePointer): void {
  const message: FramePointerMessage = { type: FRAME_POINTER, pointer }
  window.parent.postMessage(message, '*')
}
