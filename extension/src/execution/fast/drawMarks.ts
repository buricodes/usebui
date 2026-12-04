import { Annotator } from '@/annotation/Annotator'
import type { AnnotatorAnchor } from '@/annotation/Annotator'
import { loadHandFont } from '@/annotation/handFont'
import { inkFor } from '@/annotation/ink'
import { isFullyOnScreen } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'
import { wait } from '@/lib/timing'
import type { ShotSize } from '@/services/act/protocol'
import type { ActShape, ActStep } from '@/types/api/models.generated'

import { targetOf } from './stepTarget'
import type { StepTarget } from './stepTarget'

type Target = Element | AnnotatorAnchor
type Pen = { colour: string }
type Draw = (sheet: Annotator, target: Target, pen: Pen) => void

const SPOT_PX = 32
const LOOSE_FACTOR = 1.5
const MAX_POINT_SHARE = 0.3
const CONTROL_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="tab"], img, svg'
const NOTE_FONT_PX = 22
const NOTE_CHARS_PER_SECOND = 22
const NOTE_AFTER_MARK_MS = 450
const SCROLL_SETTLE_MS = 400

const SHAPES: Record<ActShape, Draw> = {
  underline: (sheet, target, pen) => sheet.underline(target, pen),
  highlight: (sheet, target, pen) => sheet.highlight(target, pen),
  box: (sheet, target, pen) => sheet.outline(target, pen),
  arrow: (sheet, target, pen) => sheet.arrow(target, pen),
  note: () => {},
}

let sheet: Annotator | null = null

function openSheet(): Annotator {
  sheet ??= new Annotator()
  return sheet
}

export function clearDrawnMarks(): void {
  sheet?.destroy()
  sheet = null
}

export function hasDrawnMarks(): boolean {
  return sheet !== null && sheet.items.length > 0
}

function spotAt(point: Point): AnnotatorAnchor {
  const pageX = point.x + window.scrollX
  const pageY = point.y + window.scrollY
  return {
    rect: () =>
      new DOMRect(
        pageX - window.scrollX - SPOT_PX / 2,
        pageY - window.scrollY - SPOT_PX / 2,
        SPOT_PX,
        SPOT_PX,
      ),
  }
}

function contentRect(element: Element): DOMRect {
  const outer = element.getBoundingClientRect()
  if (element.matches(CONTROL_SELECTOR)) return outer
  const range = document.createRange()
  range.selectNodeContents(element)
  const inner = range.getBoundingClientRect()
  if (inner.width === 0 || inner.height === 0) return outer
  const loose =
    outer.width > inner.width * LOOSE_FACTOR || outer.height > inner.height * LOOSE_FACTOR
  return loose ? inner : outer
}

function hugging(element: Element): AnnotatorAnchor {
  return { rect: () => contentRect(element) }
}

function isSmall(element: Element): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width * rect.height < window.innerWidth * window.innerHeight * MAX_POINT_SHARE
}

function markTarget(found: StepTarget): Target {
  if (found.element && (found.ref || isSmall(found.element))) return hugging(found.element)
  return spotAt(found.point)
}

function isShape(name: string | undefined): name is ActShape {
  return name !== undefined && name in SHAPES
}

function writeNote(target: Target, text: string, colour: string, halo?: string) {
  const delay = NOTE_AFTER_MARK_MS
  openSheet().note(target, {
    text,
    colour,
    halo,
    delay,
    fontSize: NOTE_FONT_PX,
    charsPerSecond: NOTE_CHARS_PER_SECOND,
  })
}

function rectOfTarget(target: Target): DOMRect | null {
  return target instanceof Element ? target.getBoundingClientRect() : target.rect()
}

/** A mark on an element below or above the fold is useless, so the page scrolls to it first. */
async function bringIntoView(found: StepTarget): Promise<boolean> {
  const element = found.ref ? found.element : null
  if (!element) return false
  const rect = element.getBoundingClientRect()
  if (isFullyOnScreen(rect)) return false
  const fits = rect.height <= window.innerHeight
  const visible = rect.bottom > 0 && rect.top < window.innerHeight
  if (!fits && visible) return false
  element.scrollIntoView({ behavior: 'smooth', block: fits ? 'center' : 'start' })
  await wait(SCROLL_SETTLE_MS)
  return true
}

export async function drawMark(step: ActStep, shot: ShotSize | undefined): Promise<string> {
  const shape = step.text
  if (!isShape(shape)) return 'unknown mark'
  const found = targetOf(step, shot)
  if (typeof found === 'string') return found
  const scrolled = await bringIntoView(found)
  const target = markTarget(found)
  const rect = rectOfTarget(target)
  if (!rect) return 'nothing to draw on'
  const ink = inkFor(rect)
  await loadHandFont()
  SHAPES[shape](openSheet(), target, { colour: ink.colour })
  const text = step.value?.trim()
  if (text) writeNote(target, text, ink.colour, ink.busy ? ink.halo : undefined)
  const done = text ? `ok, drew a ${shape} with "${text}"` : `ok, drew a ${shape}`
  return scrolled ? `${done}, after scrolling it into view` : done
}
