import { getAccessibleText, isVisible } from '@/browser/actions/elementFinder'
import { readElementValue } from '@/browser/actions/elementFiller'

import type { GestureClassification, GesturePoint } from './classifyGesture'
import { getBackgroundImageUrl, hasIconGlyph } from './visualSignal'

export type GestureCandidate = { element: HTMLElement; score: number }

const MAX_RANKED_CANDIDATES = 5
const MAX_PATH_SAMPLES = 12
const GRID_SPACING_PX = 16
const MAX_GRID_SAMPLES = 300
const CONTAINMENT_GRID_SIZE = 4
const MIN_CONTAINMENT_SCORE = 0.3
const MAX_AREA_RATIO_TO_GESTURE = 6
const REPRESENTATIVE_SCORE_TOLERANCE = 0.15
const IGNORED_TAGS = new Set(['HTML', 'BODY'])
const MEANINGFUL_TAGS = new Set([
  'IMG',
  'INPUT',
  'TEXTAREA',
  'SELECT',
  'BUTTON',
  'VIDEO',
  'CANVAS',
  'IFRAME',
])

function hasIdentifyingSignal(element: HTMLElement, cache: WeakMap<HTMLElement, boolean>): boolean {
  const cached = cache.get(element)
  if (cached !== undefined) return cached

  const result =
    MEANINGFUL_TAGS.has(element.tagName) ||
    element instanceof SVGElement ||
    (element instanceof HTMLAnchorElement && Boolean(element.href)) ||
    Boolean(element.getAttribute('role')) ||
    getAccessibleText(element).trim() !== '' ||
    readElementValue(element).trim() !== '' ||
    getBackgroundImageUrl(element) !== null ||
    hasIconGlyph(element) ||
    Array.from(element.children).some((child) => hasIdentifyingSignal(child as HTMLElement, cache))

  cache.set(element, result)
  return result
}

function resolvePoint(x: number, y: number): GestureCandidate[] {
  const element = document.elementFromPoint(x, y) as HTMLElement | null
  if (!element || IGNORED_TAGS.has(element.tagName) || !isVisible(element)) return []
  return [{ element, score: 1 }]
}

function isPointInPolygon(px: number, py: number, polygon: GesturePoint[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    if (!a || !b) continue
    const crosses = a.y > py !== b.y > py
    if (!crosses) continue
    const intersectX = ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x
    if (px < intersectX) inside = !inside
  }
  return inside
}

function containmentScore(rect: DOMRect, polygon: GesturePoint[]): number {
  let inside = 0
  for (let row = 0; row < CONTAINMENT_GRID_SIZE; row++) {
    for (let col = 0; col < CONTAINMENT_GRID_SIZE; col++) {
      const px = rect.left + (rect.width * (col + 0.5)) / CONTAINMENT_GRID_SIZE
      const py = rect.top + (rect.height * (row + 0.5)) / CONTAINMENT_GRID_SIZE
      if (isPointInPolygon(px, py, polygon)) inside++
    }
  }
  return inside / (CONTAINMENT_GRID_SIZE * CONTAINMENT_GRID_SIZE)
}

function sampleAlongPath(points: GesturePoint[]): GesturePoint[] {
  if (points.length <= MAX_PATH_SAMPLES) return points

  const step = (points.length - 1) / (MAX_PATH_SAMPLES - 1)
  const sampled: GesturePoint[] = []
  for (let i = 0; i < MAX_PATH_SAMPLES; i++) {
    const point = points[Math.round(i * step)]
    if (point) sampled.push(point)
  }
  return sampled
}

function centroid(points: GesturePoint[]): { x: number; y: number } {
  let sumX = 0
  let sumY = 0
  for (const point of points) {
    sumX += point.x
    sumY += point.y
  }
  return { x: sumX / points.length, y: sumY / points.length }
}

function interiorGridPoints(
  rect: { left: number; top: number; width: number; height: number },
  polygon: GesturePoint[],
): Array<[number, number]> {
  const points: Array<[number, number]> = []
  for (let x = rect.left; x <= rect.left + rect.width; x += GRID_SPACING_PX) {
    for (let y = rect.top; y <= rect.top + rect.height; y += GRID_SPACING_PX) {
      if (points.length >= MAX_GRID_SAMPLES) return points
      if (isPointInPolygon(x, y, polygon)) points.push([x, y])
    }
  }
  return points
}

function areaOf(element: HTMLElement): number {
  const rect = element.getBoundingClientRect()
  return rect.width * rect.height
}

function findRoot(parent: number[], index: number): number {
  let current = index
  while (true) {
    const next = parent[current]
    if (next === undefined || next === current) return current
    current = next
  }
}

function union(parent: number[], a: number, b: number) {
  const rootA = findRoot(parent, a)
  const rootB = findRoot(parent, b)
  if (rootA !== rootB) parent[rootA] = rootB
}

function findClosestAncestor(ancestors: GestureCandidate[]): GestureCandidate | undefined {
  return ancestors.find(
    (candidate) =>
      !ancestors.some((other) => other !== candidate && candidate.element.contains(other.element)),
  )
}

function buildGroupTree(group: GestureCandidate[]) {
  const roots: GestureCandidate[] = []
  const childrenOf = new Map<HTMLElement, GestureCandidate[]>()

  for (const member of group) {
    const ancestors = group.filter(
      (other) => other !== member && other.element.contains(member.element),
    )
    const closest = findClosestAncestor(ancestors)

    if (!closest) {
      roots.push(member)
      continue
    }

    const siblings = childrenOf.get(closest.element)
    if (siblings) siblings.push(member)
    else childrenOf.set(closest.element, [member])
  }

  return { roots, childrenOf }
}

function selectRepresentatives(
  candidate: GestureCandidate,
  childrenOf: Map<HTMLElement, GestureCandidate[]>,
): GestureCandidate[] {
  const children = childrenOf.get(candidate.element)
  if (!children || children.length === 0) return [candidate]

  const descended = children.flatMap((child) => selectRepresentatives(child, childrenOf))
  const bestDescendedScore = Math.max(...descended.map((result) => result.score))

  if (candidate.score >= bestDescendedScore - REPRESENTATIVE_SCORE_TOLERANCE) return [candidate]
  return descended
}

function groupCandidates(candidates: GestureCandidate[]): GestureCandidate[] {
  const parent = candidates.map((_, index) => index)

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i]
      const b = candidates[j]
      if (!a || !b) continue
      if (a.element.contains(b.element) || b.element.contains(a.element)) union(parent, i, j)
    }
  }

  const groups = new Map<number, GestureCandidate[]>()
  candidates.forEach((candidate, index) => {
    const root = findRoot(parent, index)
    const group = groups.get(root)
    if (group) group.push(candidate)
    else groups.set(root, [candidate])
  })

  return Array.from(groups.values()).flatMap((group) => {
    const { roots, childrenOf } = buildGroupTree(group)
    return roots.flatMap((root) => selectRepresentatives(root, childrenOf))
  })
}

function resolveRegion(
  polygon: GesturePoint[],
  rect: { left: number; top: number; width: number; height: number },
): GestureCandidate[] {
  const center = centroid(polygon)
  const samplePoints: Array<[number, number]> = [
    ...sampleAlongPath(polygon).map((point): [number, number] => [point.x, point.y]),
    ...interiorGridPoints(rect, polygon),
    [center.x, center.y],
  ]

  const seen = new Set<HTMLElement>()
  for (const [x, y] of samplePoints) {
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) continue
    for (const element of document.elementsFromPoint(x, y) as HTMLElement[]) {
      if (!IGNORED_TAGS.has(element.tagName)) seen.add(element)
    }
  }

  const gestureArea = rect.width * rect.height
  const maxCandidateArea = gestureArea * MAX_AREA_RATIO_TO_GESTURE
  const signalCache = new WeakMap<HTMLElement, boolean>()
  const scored = Array.from(seen)
    .filter(
      (element) =>
        isVisible(element) &&
        areaOf(element) <= maxCandidateArea &&
        hasIdentifyingSignal(element, signalCache),
    )
    .map((element) => ({
      element,
      score: containmentScore(element.getBoundingClientRect(), polygon),
    }))

  return groupCandidates(scored)
    .filter((candidate) => candidate.score >= MIN_CONTAINMENT_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RANKED_CANDIDATES)
}

export function resolveGestureTarget(classification: GestureClassification): GestureCandidate[] {
  if (classification.kind === 'point') return resolvePoint(classification.x, classification.y)
  if (classification.kind === 'region')
    return resolveRegion(classification.polygon, classification.rect)
  return []
}
