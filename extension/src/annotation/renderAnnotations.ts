import { Annotator } from '@/content/Annotator'
import type { AnnotatorAnchor, AnnotatorCorner, PenPoint, TrackedItem } from '@/content/Annotator'
import { pushDebugLogs } from '@/lib/debugLog'
import type { Annotation, AnnotationEmphasis, CaptureMetadata } from '@/types/annotation'

import { inkFor } from './ink'
import { resolveTarget } from './resolver'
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

export function clearAnnotations() {
  penBusyUntil = 0
  removeEscapeListener?.()
  removeEscapeListener = null
  annotator?.destroy()
  annotator = null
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

function draw(
  target: Annotator,
  annotation: Annotation,
  capture: CaptureMetadata,
  avoid: DOMRect[],
): DrawnMark {
  const modelAnchor = documentAnchor(toDocumentRect(annotation, capture))
  const modelRect = modelAnchor.rect()!
  const resolveStarted = performance.now()
  const resolution = resolveTarget(modelRect, annotation.type, modelAnchor)
  const resolveMs = performance.now() - resolveStarted
  const anchor = resolution.anchor
  const rect = anchor.rect() ?? modelRect
  const { colour, halo } = inkFor(rect)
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
  let visibleCue: number | null = null
  let visibleItems: TrackedItem[] = []
  let visibleRects: DOMRect[] = []

  function drawOne(annotation: Annotation) {
    if (drawn.has(annotation.id) || annotator !== target) return
    drawn.add(annotation.id)
    if (visibleCue !== null && visibleCue !== annotation.cue) {
      visibleItems.forEach((item) => target.fade(item))
      visibleItems = []
      visibleRects = []
    }
    visibleCue = annotation.cue
    const drawnMark = draw(target, annotation, capture, visibleRects)
    visibleItems.push(...drawnMark.items)
    visibleRects.push(drawnMark.rect)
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
    window.clearTimeout(lingerTimer)
    const penLeft = Math.max(0, penBusyUntil - performance.now())
    lingerTimer = window.setTimeout(dismiss, penLeft + LINGER_AFTER_SPEECH_MS)
  }

  function pump() {
    if (pumpTimer !== undefined || annotator !== target) return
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
    if (annotator !== target) return
    ;[...target.items].forEach((item) => target.fade(item, FADE_OUT_MS))
    window.setTimeout(() => {
      if (annotator === target) clearAnnotations()
    }, FADE_OUT_MS + 50)
  }

  return {
    add: (more) => annotations.push(...more),
    drawCue: (cue) => {
      latestCue = Math.max(latestCue, cue)
      drawInOrder(annotations.filter((a) => a.cue === cue))
    },
    finish: () => {
      finishing = true
      pushDebugLogs([snapSummary()])
      drawInOrder(annotations)
    },
    dismiss,
  }
}
