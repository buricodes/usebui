import { keepInThisTab } from '@/browser/actions/elementFiller'
import { frameOffset } from '@/browser/dom/frames'
import type { ChildFrame } from '@/browser/dom/frames'
import { centreOf } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'
import { sendTrustedInput } from '@/services/trustedInput/trustedInputClient'
import { typingSteps } from '@/services/trustedInput/typing'

import { syntheticClick } from './syntheticInput'

function isFrame(element: Element | null | undefined): element is ChildFrame {
  return !!element && (element.tagName === 'IFRAME' || element.tagName === 'FRAME')
}

export function viewportPoint(element: HTMLElement): Point {
  const point = centreOf(element.getBoundingClientRect())
  let frame = element.ownerDocument.defaultView?.frameElement
  while (isFrame(frame)) {
    const offset = frameOffset(frame)
    point.x += offset.x
    point.y += offset.y
    frame = frame.ownerDocument.defaultView?.frameElement
  }
  return point
}

export type ClickKind = { count: number; right: boolean }

const PLAIN_CLICK: ClickKind = { count: 1, right: false }

export async function clickPointTrusted(point: Point, kind: ClickKind): Promise<boolean> {
  const button = kind.right ? 'right' : 'left'
  const sent = await sendTrustedInput([{ kind: 'click', point, count: kind.count, button }])
  return sent === 'done'
}

async function clickTrusted(element: HTMLElement, kind: ClickKind): Promise<void> {
  keepInThisTab(element)
  if (await clickPointTrusted(viewportPoint(element), kind)) return
  const local = centreOf(element.getBoundingClientRect())
  syntheticClick(element, local, kind.count, kind.right)
}

export function trustedClicker(kind: ClickKind = PLAIN_CLICK) {
  let last: Promise<void> = Promise.resolve()
  return {
    click(element: HTMLElement) {
      last = clickTrusted(element, kind)
      return last
    },
    settled: () => last,
  }
}

export async function moveTrusted(point: Point): Promise<boolean> {
  return (await sendTrustedInput([{ kind: 'move', point }])) === 'done'
}

export async function wheelTrusted(point: Point, dy: number): Promise<boolean> {
  return (await sendTrustedInput([{ kind: 'wheel', point, dy }])) === 'done'
}

export async function dragTrusted(from: Point, to: Point): Promise<boolean> {
  return (await sendTrustedInput([{ kind: 'dragDrop', from, to }])) === 'done'
}

export async function insertTrusted(text: string): Promise<boolean> {
  return (await sendTrustedInput(typingSteps(text))) === 'done'
}

export async function typeTrusted(text: string): Promise<boolean> {
  const typed = await sendTrustedInput([{ kind: 'selectAll' }, ...typingSteps(text)])
  return typed === 'done'
}

export async function pressTrusted(key: string): Promise<boolean> {
  return (await sendTrustedInput([{ kind: 'key', key }])) === 'done'
}
