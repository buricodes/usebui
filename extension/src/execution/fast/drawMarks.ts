import { Annotator } from '@/annotation/Annotator'
import type { AnnotatorAnchor, TrackedItem } from '@/annotation/Annotator'
import { loadHandFont } from '@/annotation/handFont'
import { inkFor } from '@/annotation/ink'
import { isFullyOnScreen } from '@/lib/geometry'
import type { Point } from '@/lib/geometry'
import { wait } from '@/lib/timing'
import type { ShotSize } from '@/services/act/protocol'
import type { ActShape, ActStep } from '@/types/api/models.generated'

import { hasPoint, shotToViewport } from './coords'
import { targetOf } from './stepTarget'
import type { StepTarget } from './stepTarget'

type Target = Element | AnnotatorAnchor
type Pen = { colour: string }
type Draw = (sheet: Annotator, target: Target, pen: Pen) => TrackedItem | undefined

const SPOT_PX = 32
const LOOSE_FACTOR = 1.5
const MAX_POINT_SHARE = 0.3
const CONTROL_SELECTOR =
  'button, a, input, select, textarea, [role="button"], [role="tab"], img, svg'
const NOTE_FONT_PX = 22
const NOTE_CHARS_PER_SECOND = 22
const NOTE_AFTER_MARK_MS = 450
const SCROLL_SETTLE_MS = 400
const QUIET_FADE_MS = 30_000

const SHAPES: Record<ActShape, Draw> = {
  underline: (sheet, target, pen) => sheet.underline(target, pen),
  highlight: (sheet, target, pen) => sheet.highlight(target, pen),
  box: (sheet, target, pen) => sheet.outline(target, pen),
  arrow: (sheet, target, pen) => sheet.arrow(target, pen),
  note: () => undefined,
}

let sheet: Annotator | null = null
let quietTimer: ReturnType<typeof setTimeout> | undefined
const loose = new Set<TrackedItem>()

function openSheet(): Annotator {
  sheet ??= new Annotator()
  return sheet
}

export function clearDrawnMarks(): void {
  clearTimeout(quietTimer)
  loose.clear()
  sheet?.destroy()
  sheet = null
}

function fadeAll(items: Iterable<TrackedItem>): void {
  for (const item of [...items]) sheet?.fade(item)
}

export function fadeLooseMarks(): void {
  fadeAll(loose)
  loose.clear()
}

function fadeWhenQuiet(): void {
  clearTimeout(quietTimer)
  quietTimer = setTimeout(() => {
    fadeAll(sheet?.items ?? [])
    loose.clear()
  }, QUIET_FADE_MS)
}

export function hasDrawnMarks(): boolean {
  return sheet !== null && sheet.items.length > 0
}

function spotAt(point: Point): AnnotatorAnchor {
  return pinned(point.x - SPOT_PX / 2, point.y - SPOT_PX / 2, SPOT_PX, SPOT_PX)
}

function pinned(left: number, top: number, width: number, height: number): AnnotatorAnchor {
  const pageX = left + window.scrollX
  const pageY = top + window.scrollY
  return { rect: () => new DOMRect(pageX - window.scrollX, pageY - window.scrollY, width, height) }
}

function areaOf(step: ActStep, shot: ShotSize | undefined): AnnotatorAnchor | null {
  if (!shot || !hasPoint(step.x, step.y) || !hasPoint(step.toX, step.toY)) return null
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const from = shotToViewport({ x: step.x!, y: step.y! }, shot, viewport)
  const to = shotToViewport({ x: step.toX!, y: step.toY! }, shot, viewport)
  return pinned(from.x, from.y, to.x - from.x, to.y - from.y)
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

type Placed = { target: Target; scrolled: boolean; loose: boolean }

function markTarget(found: StepTarget, scrolled: boolean): Placed {
  if (found.element && (found.ref || isSmall(found.element))) {
    return { target: hugging(found.element), scrolled, loose: false }
  }
  return { target: spotAt(found.point), scrolled, loose: true }
}

function isShape(name: string | undefined): name is ActShape {
  return name !== undefined && name in SHAPES
}

function writeNote(target: Target, text: string, colour: string, halo?: string): TrackedItem {
  const delay = NOTE_AFTER_MARK_MS
  return openSheet().note(target, {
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

async function place(step: ActStep, shot: ShotSize | undefined): Promise<Placed | string> {
  const area = areaOf(step, shot)
  if (area) return { target: area, scrolled: false, loose: true }
  const found = targetOf(step, shot)
  if (typeof found === 'string') return found
  return markTarget(found, await bringIntoView(found))
}

function keepLoose(items: (TrackedItem | undefined)[]): void {
  for (const item of items) if (item) loose.add(item)
}

export async function drawMark(step: ActStep, shot: ShotSize | undefined): Promise<string> {
  const shape = step.text
  if (!isShape(shape)) return 'unknown mark'
  const placed = await place(step, shot)
  if (typeof placed === 'string') return placed
  const { target, scrolled } = placed
  const rect = rectOfTarget(target)
  if (!rect) return 'nothing to draw on'
  const ink = inkFor(rect)
  await loadHandFont()
  const mark = SHAPES[shape](openSheet(), target, { colour: ink.colour })
  const text = step.value?.trim()
  const note = text
    ? writeNote(target, text, ink.colour, ink.busy ? ink.halo : undefined)
    : undefined
  if (placed.loose) keepLoose([mark, note])
  fadeWhenQuiet()
  const done = text ? `ok, drew a ${shape} with "${text}"` : `ok, drew a ${shape}`
  return scrolled ? `${done}, after scrolling it into view` : done
}
