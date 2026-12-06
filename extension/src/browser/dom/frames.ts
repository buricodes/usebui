import type { Point } from '@/lib/geometry'

export type ChildFrame = HTMLIFrameElement | HTMLFrameElement

export function childFrames(): ChildFrame[] {
  return Array.from(document.querySelectorAll<ChildFrame>('iframe, frame'))
}

export function childFrameOf(source: MessageEventSource | null): ChildFrame | null {
  if (!source) return null
  return childFrames().find((frame) => frame.contentWindow === source) ?? null
}

export function frameOffset(frame: ChildFrame): Point {
  const box = frame.getBoundingClientRect()
  const style = getComputedStyle(frame)
  return {
    x: box.left + frame.clientLeft + (parseFloat(style.paddingLeft) || 0),
    y: box.top + frame.clientTop + (parseFloat(style.paddingTop) || 0),
  }
}
