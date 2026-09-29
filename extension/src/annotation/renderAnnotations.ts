import { Annotator, rectOf } from '@/annotation/Annotator'
import type {
  AnnotatorAnchor,
  AnnotatorCorner,
  PenPoint,
  TrackedItem,
} from '@/annotation/Annotator'
import { pushDebugLogs } from '@/lib/debugLog'
import type { Annotation, AnnotationEmphasis, CaptureMetadata } from '@/types/annotation'

import { inkFor } from './ink'
import { resolveHost, resolveTarget } from './resolver'
import type { SnapKind } from './resolver'

const MODEL_SPACE = 1000
const MIN_TARGET_PX = 8
const PEN_GAP_MS = 180
const BURST_STAGGER_MS = 230
const LINGER_AFTER_SPEECH_MS = 4000
const FADE_OUT_MS = 600
const BURST_GAP_PX = 24
const BURST_BOW = 0.03
const CATCH_UP_PEN_SCALE = 3
const BUSY_PEN_SCALE = 1.6
const UNSNAPPED_WIDTH_SCALE = 0.85
const UNSNAPPED_OPACITY_SCALE = 0.75
const DEBUG_FLAG_KEY = 'buiAnnotateDebug'
const MAX_LOOP_WIDTH_PX = 160
const MAX_LOOP_HEIGHT_PX = 70
const KEPT_CHECK_MS = 300
const KEPT_MOVE_TOLERANCE_PX = 6
const GEOMETRY_TYPES = new Set<Annotation['type']>(['line', 'curve', 'marker', 'text'])
const GEOMETRY_WIDTH_SCALE = 0.8
const FRAME_LINE_OPACITY = 0.85
const HIGH_CONFIDENCE_JITTER_PX = 1.2
const MEDIUM_CONFIDENCE_JITTER_PX = 2.4
const LOW_CONFIDENCE_JITTER_PX = 3.6

const EMPHASIS_STYLE: Record<AnnotationEmphasis, { width: number; opacity: number }> = {
  primary: { width: 3, opacity: 1 },
  secondary: { width: 2.4, opacity: 0.85 },
  muted: { width: 1.8, opacity: 0.55 },
}

type DocumentRect = { x: number; y: number; w: number; h: number }

export type PenTrace = (points: PenPoint[], durationMs: number, linear?: boolean) => void

export type AnnotationSet = {
  add: (annotations: Annotation[]) => void
  drawCue: (cue: number) => void
  finish: () => void
  dismiss: () => void
  keep: () => void
}

const snapCounts: Record<SnapKind, number> = { element: 0, group: 0, blend: 0, host: 0, raw: 0 }

function isDebugView(): boolean {
  try {
    return window.localStorage.getItem(DEBUG_FLAG_KEY) === '1'
  } catch {
    return false
  }
}

function snapSummary(): string {
  const total = Object.values(snapCounts).reduce((sum, n) => sum + n, 0)
  const snapped = snapCounts.element + snapCounts.group + snapCounts.blend
  const parts = (Object.keys(snapCounts) as SnapKind[]).map((k) => `${k} ${snapCounts[k]}`)
  return `[annotate] snap totals this page: ${parts.join(', ')} (${total ? Math.round((snapped / total) * 100) : 0}% snapped)`
}

let annotator: Annotator | null = null
let penBusyUntil = 0
let removeEscapeListener: (() => void) | null = null
const keptItems = new Set<TrackedItem>()
const keptSketchItems = new Set<TrackedItem>()
let stopKeptWatch: (() => void) | null = null
let hiddenForCapture = 0

function clearAnnotations() {
  penBusyUntil = 0
  keptItems.clear()
  keptSketchItems.clear()
  hiddenForCapture = 0
  stopKeptWatch?.()
  stopKeptWatch = null
  removeEscapeListener?.()
  removeEscapeListener = null
  annotator?.destroy()
  annotator = null
}

function movedFrom(before: DOMRect | null, after: DOMRect | null): boolean {
  if (!before || !after) return true
  return (
    Math.abs(before.left - after.left) > KEPT_MOVE_TOLERANCE_PX ||
    Math.abs(before.top - after.top) > KEPT_MOVE_TOLERANCE_PX ||
    Math.abs(before.width - after.width) > KEPT_MOVE_TOLERANCE_PX ||
    Math.abs(before.height - after.height) > KEPT_MOVE_TOLERANCE_PX
  )
}

function overlapsKept(element: Element): boolean {
  const r = element.getBoundingClientRect()
  return [...keptItems].some((item) => {
    const k = rectOf(item.target)
    return (
      k !== null && k.left < r.right && k.right > r.left && k.top < r.bottom && k.bottom > r.top
    )
  })
}

function watchKept() {
  if (stopKeptWatch) return
  const href = location.href
  const baseline = new Map<TrackedItem, DOMRect | null>()
  const timer = window.setInterval(() => {
    if (location.href !== href) return clearAnnotations()
    for (const item of keptItems) {
      const now = rectOf(item.target)
      if (!baseline.has(item)) baseline.set(item, now)
      else if (movedFrom(baseline.get(item)!, now)) return clearAnnotations()
    }
  }, KEPT_CHECK_MS)
  const onMedia = (event: Event) => {
    if (event.target instanceof HTMLVideoElement && overlapsKept(event.target)) clearAnnotations()
  }
  document.addEventListener('play', onMedia, true)
  document.addEventListener('seeking', onMedia, true)
  stopKeptWatch = () => {
    window.clearInterval(timer)
    document.removeEventListener('play', onMedia, true)
    document.removeEventListener('seeking', onMedia, true)
  }
}

export function releaseUnkept() {
  if (!annotator) return
  if (keptItems.size === 0) {
    clearAnnotations()
    return
  }
  const current = annotator
  ;[...current.items].filter((item) => !keptItems.has(item)).forEach((item) => current.fade(item))
}

export async function hideKeptForCapture(): Promise<() => void> {
  if (!annotator || keptItems.size === 0) return () => {}
  const current = annotator
  hiddenForCapture++
  current.setHidden(true)
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  let restored = false
  return () => {
    if (restored) return
    restored = true
    hiddenForCapture = Math.max(0, hiddenForCapture - 1)
    if (hiddenForCapture === 0) current.setHidden(false)
  }
}

function ensureAnnotator(): Annotator {
  if (annotator) return annotator
  annotator = new Annotator({ texture: 'marker' })
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') clearAnnotations()
  }
  window.addEventListener('keydown', onKeyDown, true)
  removeEscapeListener = () => window.removeEventListener('keydown', onKeyDown, true)
  return annotator
}

function toDocumentRect(annotation: Annotation, capture: CaptureMetadata): DocumentRect {
  const { box } = annotation.target
  let w = (box.w / MODEL_SPACE) * capture.viewportWidth
  let h = (box.h / MODEL_SPACE) * capture.viewportHeight
  let x = (box.x / MODEL_SPACE) * capture.viewportWidth + capture.scrollX
  let y = (box.y / MODEL_SPACE) * capture.viewportHeight + capture.scrollY
  if (GEOMETRY_TYPES.has(annotation.type)) return { x, y, w, h }
  if (w < MIN_TARGET_PX) {
    x -= (MIN_TARGET_PX - w) / 2
    w = MIN_TARGET_PX
  }
  if (h < MIN_TARGET_PX) {
    y -= (MIN_TARGET_PX - h) / 2
    h = MIN_TARGET_PX
  }
  return { x, y, w, h }
}

function documentAnchor(rect: DocumentRect): AnnotatorAnchor {
  return {
    rect: () => new DOMRect(rect.x - window.scrollX, rect.y - window.scrollY, rect.w, rect.h),
  }
}

function arrowCorner(rect: DOMRect): AnnotatorCorner {
  const vertical = rect.top + rect.height / 2 > window.innerHeight * 0.66 ? 'top' : 'bottom'
  const horizontal = rect.left + rect.width / 2 > window.innerWidth / 2 ? 'left' : 'right'
  return `${vertical}-${horizontal}`
}

type DrawnMark = { items: TrackedItem[]; rect: DOMRect }

function drawOrder(annotation: Annotation): number {
  if (annotation.role === 'backdrop') return -2
  if (annotation.role === 'construction') return -1
  switch (annotation.type) {
    case 'box':
    case 'highlight':
    case 'bracket':
      return 0
    case 'line':
    case 'curve':
      return annotation.dashed ? 1 : 2
    case 'circle':
    case 'underline':
    case 'strike':
      return 2
    case 'marker':
    case 'arrow':
      return 3
    default:
      return 4
  }
}

function inDrawOrder(list: Annotation[]): Annotation[] {
  return [...list].sort((a, b) => a.cue - b.cue || drawOrder(a) - drawOrder(b))
}

function pointsWithin(annotation: Annotation): PenPoint[] {
  const { box } = annotation.target
  return (annotation.points ?? []).map((p) => ({
    x: box.w > 0 ? (p.x - box.x) / box.w : 0.5,
    y: box.h > 0 ? (p.y - box.y) / box.h : 0.5,
  }))
}

function clipSegment(a: PenPoint, b: PenPoint, box: DOMRect): [PenPoint, PenPoint] | null {
  let t0 = 0
  let t1 = 1
  const dx = b.x - a.x
  const dy = b.y - a.y
  const edges: Array<[number, number]> = [
    [-dx, a.x - box.left],
    [dx, box.right - a.x],
    [-dy, a.y - box.top],
    [dy, box.bottom - a.y],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const t = q / p
    if (p < 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t0 > t1) return null
  }
  return [
    { x: a.x + t0 * dx, y: a.y + t0 * dy },
    { x: a.x + t1 * dx, y: a.y + t1 * dy },
  ]
}

function clipToBounds(points: PenPoint[], rect: DOMRect, bounds: DOMRect | null): PenPoint[] {
  if (!bounds || rect.width <= 0 || rect.height <= 0) return points
  const toPx = (p: PenPoint) => ({
    x: rect.left + p.x * rect.width,
    y: rect.top + p.y * rect.height,
  })
  const toFraction = (p: PenPoint) => ({
    x: (p.x - rect.left) / rect.width,
    y: (p.y - rect.top) / rect.height,
  })
  const runs: PenPoint[][] = []
  let run: PenPoint[] = []
  for (let i = 1; i < points.length; i++) {
    const clipped = clipSegment(toPx(points[i - 1]!), toPx(points[i]!), bounds)
    if (!clipped) {
      if (run.length) runs.push(run)
      run = []
      continue
    }
    if (!run.length) run.push(clipped[0])
    run.push(clipped[1])
  }
  if (run.length) runs.push(run)
  const length = (r: PenPoint[]) =>
    r.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - r[i - 1]!.x, p.y - r[i - 1]!.y) : 0), 0)
  const longest = runs.sort((a, b) => length(b) - length(a))[0]
  return longest ? longest.map(toFraction) : []
}

function drawGeometry(
  target: Annotator,
  annotation: Annotation,
  capture: CaptureMetadata,
): DrawnMark {
  const modelAnchor = documentAnchor(toDocumentRect(annotation, capture))
  const modelRect = modelAnchor.rect()!
  const resolution = resolveHost(modelRect, modelAnchor)
  const anchor = resolution.anchor
  const rect = anchor.rect() ?? modelRect
  const ink = inkFor(rect, capture)
  const colour = annotation.tone ? (ink.tones[annotation.tone - 1] ?? ink.accent) : ink.accent
  const halo = ink.halo
  const base = EMPHASIS_STYLE[annotation.emphasis]
  const seeThrough =
    annotation.space === 'frame' && (annotation.type === 'line' || annotation.type === 'curve')
  const style = {
    width: base.width * GEOMETRY_WIDTH_SCALE,
    opacity: base.opacity * (seeThrough ? FRAME_LINE_OPACITY : 1),
    colour,
  }
  target.underlay =
    (resolution.kind === 'host' || annotation.space === 'sketch') && ink.busy ? ink.halo : null

  snapCounts[resolution.kind]++
  pushDebugLogs([
    `[annotate] ${annotation.id} ${annotation.type} -> ${resolution.kind} ${resolution.label}`,
  ])

  if (annotation.role === 'backdrop') {
    target.underlay = null
    return { items: [target.backdrop(anchor, pointsWithin(annotation), ink.paper)], rect }
  }

  switch (annotation.type) {
    case 'marker':
      return { items: [target.marker(anchor, style)], rect }
    case 'text':
      return { items: [target.write(anchor, { text: annotation.text ?? '', colour, halo })], rect }
    default:
      return {
        items: [
          target.polyline(anchor, {
            ...style,
            points: clipToBounds(pointsWithin(annotation), rect, resolution.bounds?.() ?? null),
            smooth: annotation.type === 'curve',
            dashed: annotation.dashed,
            arrow: annotation.arrow,
            fill: annotation.fill,
            jitter:
              annotation.confidence === 'high'
                ? HIGH_CONFIDENCE_JITTER_PX
                : annotation.confidence === 'low'
                  ? LOW_CONFIDENCE_JITTER_PX
                  : MEDIUM_CONFIDENCE_JITTER_PX,
          }),
        ],
        rect,
      }
  }
}

function draw(
  target: Annotator,
  annotation: Annotation,
  capture: CaptureMetadata,
  avoid: DOMRect[],
): DrawnMark {
  if (GEOMETRY_TYPES.has(annotation.type)) return drawGeometry(target, annotation, capture)
  const modelAnchor = documentAnchor(toDocumentRect(annotation, capture))
  const modelRect = modelAnchor.rect()!
  const resolveStarted = performance.now()
  const resolution = resolveTarget(modelRect, annotation.type, modelAnchor)
  const resolveMs = performance.now() - resolveStarted
  const anchor = resolution.anchor
  const rect = anchor.rect() ?? modelRect
  const { colour, halo, busy } = inkFor(rect, capture)
  target.underlay = resolution.kind === 'host' && busy ? halo : null
  const base = EMPHASIS_STYLE[annotation.emphasis]
  const style =
    resolution.kind === 'raw'
      ? {
          width: base.width * UNSNAPPED_WIDTH_SCALE,
          opacity: base.opacity * UNSNAPPED_OPACITY_SCALE,
          colour,
        }
      : { ...base, colour }
  const isPrimary = annotation.emphasis === 'primary'
  const items: TrackedItem[] = []

  snapCounts[resolution.kind]++
  pushDebugLogs([
    `[annotate] ${annotation.id} ${annotation.type} -> ${resolution.kind} (iou ${resolution.iou.toFixed(2)}, ${resolveMs.toFixed(1)}ms) ${resolution.label}`,
  ])
  if (isDebugView() && resolution.kind !== 'raw') items.push(target.ghost(modelAnchor))

  switch (annotation.type) {
    case 'box':
      items.push(target.outline(anchor, { ...style, radius: 8 }))
      break
    case 'circle':
      items.push(
        rect.width > MAX_LOOP_WIDTH_PX || rect.height > MAX_LOOP_HEIGHT_PX
          ? target.outline(anchor, { ...style, radius: 8 })
          : target.loop(anchor, style),
      )
      break
    case 'highlight':
      items.push(target.highlight(anchor, { opacity: 0.28 * style.opacity, colour }))
      break
    case 'bracket':
      items.push(target.bracket(anchor, style))
      break
    case 'underline':
      items.push(target.underline(anchor, style))
      break
    case 'arrow':
      items.push(target.arrow(anchor, { ...style, from: arrowCorner(rect) }))
      break
    case 'strike':
      items.push(target.strike(anchor, style))
      break
    case 'label':
      items.push(target.note(anchor, { text: annotation.text ?? '', colour, halo, avoid }))
      break
  }

  if (isPrimary && (annotation.type === 'box' || annotation.type === 'circle')) {
    items.push(
      target.burst(anchor, {
        corner: 'top-right',
        delay: Math.max(0, penBusyUntil - performance.now()) + PEN_GAP_MS / 2,
        stagger: BURST_STAGGER_MS,
        width: style.width,
        colour,
        gap: BURST_GAP_PX,
        bow: BURST_BOW,
        pen: true,
      }),
    )
  }
  return { items, rect }
}

export function prepareAnnotations(capture: CaptureMetadata, onTrace?: PenTrace): AnnotationSet {
  const target = ensureAnnotator()
  const annotations: Annotation[] = []
  target.onPen = ({ g, points, dur, delay, linear }) => {
    penBusyUntil = Math.max(penBusyUntil, performance.now() + delay + dur)
    if (!onTrace) return
    window.setTimeout(() => {
      if (annotator !== target || !g.isConnected) return
      const m = g.getCTM()
      if (!m) return
      onTrace(
        points.map((p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f })),
        dur,
        linear,
      )
    }, delay)
  }
  const drawn = new Set<string>()
  const ownItems: TrackedItem[] = []
  let keepMode = false
  let replacedOldSketch = false
  let dismissed = false
  let visibleCue: number | null = null
  let visibleItems: TrackedItem[] = []
  let visibleRects: DOMRect[] = []

  function drawOne(annotation: Annotation) {
    if (dismissed || drawn.has(annotation.id) || annotator !== target) return
    drawn.add(annotation.id)
    if (visibleCue !== null && visibleCue !== annotation.cue) {
      visibleItems.forEach((item) => (keepMode ? target.dim(item) : target.fade(item)))
      visibleItems = []
      visibleRects = []
    }
    visibleCue = annotation.cue
    if (annotation.space === 'sketch' && !replacedOldSketch) {
      replacedOldSketch = true
      keptSketchItems.forEach((item) => {
        keptItems.delete(item)
        target.fade(item)
      })
      keptSketchItems.clear()
    }
    const drawnMark = draw(target, annotation, capture, visibleRects)
    target.underlay = null
    if (annotation.space === 'sketch') {
      keepMode = true
      drawnMark.items.forEach((item) => {
        keptItems.add(item)
        keptSketchItems.add(item)
      })
      watchKept()
      return
    }
    visibleItems.push(...drawnMark.items)
    visibleRects.push(drawnMark.rect)
    if (keepMode) {
      drawnMark.items.forEach((item) => keptItems.add(item))
      watchKept()
    } else {
      ownItems.push(...drawnMark.items)
    }
  }

  const pending: Annotation[] = []
  let pumpTimer: number | undefined
  let latestCue = -1

  function penScaleFor(annotation: Annotation): number {
    if (annotation.cue < latestCue) return CATCH_UP_PEN_SCALE
    return pending.some((a) => a.cue === annotation.cue) ? BUSY_PEN_SCALE : 1
  }
  let lingerTimer: number | undefined
  let finishing = false

  function scheduleLinger() {
    if (keepMode) return
    window.clearTimeout(lingerTimer)
    const penLeft = Math.max(0, penBusyUntil - performance.now())
    lingerTimer = window.setTimeout(dismiss, penLeft + LINGER_AFTER_SPEECH_MS)
  }

  function pump() {
    if (dismissed || pumpTimer !== undefined || annotator !== target) return
    const next = pending.shift()
    if (!next) {
      if (finishing) scheduleLinger()
      return
    }
    const run = () => {
      pumpTimer = undefined
      target.penScale = penScaleFor(next)
      drawOne(next)
      pump()
    }
    const wait = Math.max(0, penBusyUntil + PEN_GAP_MS - performance.now())
    if (wait === 0) run()
    else pumpTimer = window.setTimeout(run, wait)
  }

  function drawInOrder(list: Annotation[]) {
    for (const annotation of list) {
      if (!drawn.has(annotation.id) && !pending.includes(annotation)) pending.push(annotation)
    }
    pump()
  }

  function dismiss() {
    window.clearTimeout(lingerTimer)
    dismissed = true
    pending.length = 0
    window.clearTimeout(pumpTimer)
    pumpTimer = undefined
    if (annotator !== target) return
    ownItems.splice(0).forEach((item) => target.fade(item, FADE_OUT_MS))
    window.setTimeout(() => {
      if (annotator === target && target.items.length === 0) clearAnnotations()
    }, FADE_OUT_MS + 50)
  }

  return {
    add: (more) => annotations.push(...more),
    drawCue: (cue) => {
      latestCue = Math.max(latestCue, cue)
      drawInOrder(inDrawOrder(annotations.filter((a) => a.cue === cue)))
    },
    finish: () => {
      finishing = true
      pushDebugLogs([snapSummary()])
      drawInOrder(inDrawOrder(annotations))
    },
    dismiss,
    keep: () => {
      keepMode = true
    },
  }
}
