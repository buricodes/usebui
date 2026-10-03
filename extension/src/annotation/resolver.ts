import { isVisible } from '@/browser/dom'
import { isBuiElement } from '@/browser/dom'
import type { AnnotatorAnchor } from '@/annotation/Annotator'
import type { AnnotationPrimitive } from '@/types/annotation'
import { boxArea, centreOf, isPartlyOnScreen, overlapArea } from '@/lib/geometry'
import type { Box } from '@/lib/geometry'

type SnapKind = 'element' | 'group' | 'blend' | 'host' | 'raw'

type Resolution = {
  kind: SnapKind
  anchor: AnnotatorAnchor
  iou: number
  label: string
  bounds?: () => DOMRect | null
}

const PROBE_POINTS: Array<[number, number]> = [
  [0.5, 0.5],
  [0.2, 0.2],
  [0.8, 0.2],
  [0.2, 0.8],
  [0.8, 0.8],
]
const MAX_ANCESTOR_DEPTH = 6
const MAX_CHILDREN_PER_ANCESTOR = 60
const MAX_VIEWPORT_COVERAGE = 0.9
const MIN_IOU = 0.45
const GROUP_MEMBER_INSIDE = 0.7
const EDGE_TOLERANCE_PX = 10
const EDGE_TOLERANCE_RATIO = 0.08
const MIN_EDGES_FOR_BLEND = 2
const OVERSIZE_RATIO = 2.5
const OVERSIZE_FACTOR = 0.6
const SEMANTIC_BONUS = 0.05
const WRAPPER_PENALTY = 0.05
const IGNORED_TAGS = new Set(['HTML', 'BODY'])
const HOST_TAGS = new Set(['VIDEO', 'CANVAS', 'IFRAME', 'EMBED', 'OBJECT'])
const GEOMETRY_HOST_TAGS = new Set([...HOST_TAGS, 'IMG'])
const SEMANTIC_TAGS = new Set([
  'A',
  'BUTTON',
  'LI',
  'ARTICLE',
  'SECTION',
  'ASIDE',
  'NAV',
  'HEADER',
  'FOOTER',
  'IMG',
  'SVG',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'LABEL',
  'TABLE',
  'TR',
  'TD',
  'TH',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
])

function iou(a: Box, b: Box): number {
  const inter = overlapArea(a, b)
  const union = boxArea(a) + boxArea(b) - inter
  return union > 0 ? inter / union : 0
}

function unionOf(rects: Box[]): Box {
  return {
    left: Math.min(...rects.map((r) => r.left)),
    top: Math.min(...rects.map((r) => r.top)),
    right: Math.max(...rects.map((r) => r.right)),
    bottom: Math.max(...rects.map((r) => r.bottom)),
  }
}

function describe(element: Element): string {
  const role = element.getAttribute('role')
  const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)
  return `${element.tagName.toLowerCase()}${role ? `[${role}]` : ''}${text ? ` "${text}"` : ''}`
}

function parentOf(element: Element): Element | null {
  if (element.parentElement) return element.parentElement
  const root = element.getRootNode()
  return root instanceof ShadowRoot ? root.host : null
}

function hitAt(x: number, y: number): Element | null {
  let hit = document.elementsFromPoint(x, y).find((el) => !isBuiElement(el)) ?? null
  while (hit?.shadowRoot) {
    const inner = hit.shadowRoot.elementsFromPoint(x, y)[0]
    if (!inner || inner === hit) break
    hit = inner
  }
  return hit
}

function isCandidate(element: Element, viewportArea: number, target: Box): boolean {
  if (IGNORED_TAGS.has(element.tagName) || isBuiElement(element)) return false
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false
  if (rect.width * rect.height >= viewportArea * MAX_VIEWPORT_COVERAGE) return false
  if (overlapArea(rect, target) === 0) return false
  return !(element instanceof HTMLElement) || isVisible(element)
}

function isSemantic(element: Element): boolean {
  return (
    SEMANTIC_TAGS.has(element.tagName.toUpperCase()) ||
    element.hasAttribute('role') ||
    element.hasAttribute('data-testid')
  )
}

function hasVisualBoundary(element: Element): boolean {
  const style = getComputedStyle(element)
  const transparent =
    style.backgroundColor === 'rgba(0, 0, 0, 0)' || style.backgroundColor === 'transparent'
  return (
    !transparent ||
    parseFloat(style.borderTopWidth) > 0 ||
    parseFloat(style.borderLeftWidth) > 0 ||
    style.boxShadow !== 'none' ||
    style.backgroundImage !== 'none'
  )
}

function gatherCandidates(target: Box): { hits: Element[]; candidates: Element[] } {
  const width = target.right - target.left
  const height = target.bottom - target.top
  const viewportArea = window.innerWidth * window.innerHeight
  const hits: Element[] = []
  const seen = new Set<Element>()
  const candidates: Element[] = []

  function add(element: Element) {
    if (seen.has(element)) return
    seen.add(element)
    if (isCandidate(element, viewportArea, target)) candidates.push(element)
  }

  for (const [fx, fy] of PROBE_POINTS) {
    const hit = hitAt(target.left + width * fx, target.top + height * fy)
    if (!hit) continue
    hits.push(hit)
    let current: Element | null = hit
    for (let depth = 0; current && depth <= MAX_ANCESTOR_DEPTH; depth++) {
      add(current)
      Array.from(current.children).slice(0, MAX_CHILDREN_PER_ANCESTOR).forEach(add)
      current = parentOf(current)
    }
  }
  return { hits, candidates }
}

function score(element: Element, target: Box): { overlap: number; ranked: number } {
  const rect = element.getBoundingClientRect()
  const overlap = iou(rect, target)
  let ranked = overlap
  if (boxArea(rect) > boxArea(target) * OVERSIZE_RATIO) ranked *= OVERSIZE_FACTOR
  if (isSemantic(element)) ranked += SEMANTIC_BONUS
  else if (!hasVisualBoundary(element)) ranked -= WRAPPER_PENALTY
  return { overlap, ranked }
}

function bestGroup(
  candidates: Element[],
  target: Box,
): { members: Element[]; overlap: number } | null {
  const byParent = new Map<Element, Element[]>()
  for (const element of candidates) {
    const rect = element.getBoundingClientRect()
    if (overlapArea(rect, target) < boxArea(rect) * GROUP_MEMBER_INSIDE) continue
    const parent = parentOf(element)
    if (!parent) continue
    byParent.set(parent, [...(byParent.get(parent) ?? []), element])
  }

  let best: { members: Element[]; overlap: number } | null = null
  for (const members of byParent.values()) {
    if (members.length < 2) continue
    const overlap = iou(unionOf(members.map((m) => m.getBoundingClientRect())), target)
    if (!best || overlap > best.overlap) best = { members, overlap }
  }
  return best
}

function liveRect(element: Element): DOMRect | null {
  if (!element.isConnected) return null
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 ? rect : null
}

function elementAnchor(element: Element): AnnotatorAnchor {
  return { rect: () => liveRect(element) }
}

function groupAnchor(members: Element[]): AnnotatorAnchor {
  return {
    rect: () => {
      const rects = members.map(liveRect).filter((r): r is DOMRect => r !== null)
      if (rects.length === 0) return null
      const u = unionOf(rects)
      return new DOMRect(u.left, u.top, u.right - u.left, u.bottom - u.top)
    },
  }
}

type Tolerance = { x: number; y: number }

function toleranceFor(target: Box): Tolerance {
  return {
    x: Math.max(EDGE_TOLERANCE_PX, (target.right - target.left) * EDGE_TOLERANCE_RATIO),
    y: Math.max(EDGE_TOLERANCE_PX, (target.bottom - target.top) * EDGE_TOLERANCE_RATIO),
  }
}

function edgeDeltas(base: Box, target: Box, tolerance: Tolerance) {
  const pick = (elementEdge: number, modelEdge: number, limit: number) =>
    Math.abs(elementEdge - modelEdge) <= limit ? 0 : modelEdge - elementEdge
  return {
    left: pick(base.left, target.left, tolerance.x),
    top: pick(base.top, target.top, tolerance.y),
    right: pick(base.right, target.right, tolerance.x),
    bottom: pick(base.bottom, target.bottom, tolerance.y),
  }
}

function edgesWithin(base: Box, target: Box, tolerance: Tolerance): number {
  return Object.values(edgeDeltas(base, target, tolerance)).filter((d) => d === 0).length
}

function blendAnchor(element: Element, target: Box, tolerance: Tolerance): AnnotatorAnchor {
  const delta = edgeDeltas(element.getBoundingClientRect(), target, tolerance)
  return {
    rect: () => {
      const r = liveRect(element)
      if (!r) return null
      const left = r.left + delta.left
      const top = r.top + delta.top
      return new DOMRect(left, top, r.right + delta.right - left, r.bottom + delta.bottom - top)
    },
  }
}

function contentRect(host: Element): DOMRect | null {
  const r = liveRect(host)
  if (!r || !(host instanceof HTMLVideoElement) || !host.videoWidth || !host.videoHeight) return r
  const fit = getComputedStyle(host).objectFit
  if (fit === 'fill' || fit === 'none') return r
  const scale =
    fit === 'cover'
      ? Math.max(r.width / host.videoWidth, r.height / host.videoHeight)
      : Math.min(r.width / host.videoWidth, r.height / host.videoHeight)
  const width = host.videoWidth * scale
  const height = host.videoHeight * scale
  return new DOMRect(r.left + (r.width - width) / 2, r.top + (r.height - height) / 2, width, height)
}

function hostAnchor(host: Element, target: Box): AnnotatorAnchor {
  const base = contentRect(host) ?? host.getBoundingClientRect()
  const fraction = {
    left: (target.left - base.left) / base.width,
    top: (target.top - base.top) / base.height,
    width: (target.right - target.left) / base.width,
    height: (target.bottom - target.top) / base.height,
  }
  return {
    rect: () => {
      const r = contentRect(host)
      if (!r) return null
      return new DOMRect(
        r.left + fraction.left * r.width,
        r.top + fraction.top * r.height,
        fraction.width * r.width,
        fraction.height * r.height,
      )
    },
  }
}

export function resolveHost(target: DOMRect, fallback: AnnotatorAnchor): Resolution {
  const raw: Resolution = { kind: 'raw', anchor: fallback, iou: 0, label: 'page' }
  if (!isPartlyOnScreen(target)) return { ...raw, label: 'off screen' }
  const centre = centreOf(target)
  const hit = hitAt(centre.x, centre.y)
  let host: Element | null = hit
  for (let depth = 0; host && depth <= MAX_ANCESTOR_DEPTH; depth++) {
    if (GEOMETRY_HOST_TAGS.has(host.tagName)) {
      const element = host
      return {
        kind: 'host',
        anchor: hostAnchor(element, target),
        iou: 0,
        label: describe(element),
        bounds: () => contentRect(element),
      }
    }
    host = parentOf(host)
  }
  return raw
}

export function resolveTarget(
  target: DOMRect,
  type: AnnotationPrimitive,
  fallback: AnnotatorAnchor,
): Resolution {
  const raw: Resolution = { kind: 'raw', anchor: fallback, iou: 0, label: 'unsnapped' }
  if (!isPartlyOnScreen(target)) return { ...raw, label: 'off screen' }

  const { hits, candidates } = gatherCandidates(target)
  const host = hits.find((hit) => HOST_TAGS.has(hit.tagName))
  if (host) {
    return { kind: 'host', anchor: hostAnchor(host, target), iou: 0, label: describe(host) }
  }
  if (candidates.length === 0) return raw

  let best: { element: Element; overlap: number; ranked: number } | null = null
  for (const element of candidates) {
    const s = score(element, target)
    if (!best || s.ranked > best.ranked) best = { element, ...s }
  }
  if (!best) return raw

  const tolerance = toleranceFor(target)
  const bestRect = best.element.getBoundingClientRect()
  const bestEdges = best.overlap >= MIN_IOU ? edgesWithin(bestRect, target, tolerance) : 0
  const snapElement: Resolution = {
    kind: 'element',
    anchor: elementAnchor(best.element),
    iou: best.overlap,
    label: describe(best.element),
  }

  if (type === 'highlight') return bestEdges === 4 ? snapElement : { ...raw, iou: best.overlap }

  const group = bestGroup(candidates, target)
  if (group && group.overlap > best.overlap) {
    const groupRect = unionOf(group.members.map((m) => m.getBoundingClientRect()))
    if (edgesWithin(groupRect, target, tolerance) === 4) {
      return {
        kind: 'group',
        anchor: groupAnchor(group.members),
        iou: group.overlap,
        label: `${group.members.length}× ${describe(group.members[0]!)}`,
      }
    }
  }
  if (bestEdges === 4) return snapElement
  if (bestEdges >= MIN_EDGES_FOR_BLEND) {
    return {
      kind: 'blend',
      anchor: blendAnchor(best.element, target, tolerance),
      iou: best.overlap,
      label: `${describe(best.element)} (${bestEdges}/4 edges)`,
    }
  }
  return { ...raw, iou: best.overlap }
}
