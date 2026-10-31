import { getAccessibleText, isVisible } from '@/browser/dom'
import { readElementValue } from '@/browser/actions/elementFiller'
import { boxArea } from '@/lib/geometry'

import type { GestureSurface } from '@/types/api/models.generated'

import type { GestureClassification, GesturePoint, GestureRect } from './classifyGesture'
import { alongLine, circledText, insidePolygon, underPoint } from './circledText'
import type { WordTest } from './circledText'
import { deepElementsFromPoint, textRoots } from './deepPoint'
import { isPointInPolygon } from './polygon'
import { getBackgroundImageUrl, hasIconGlyph } from './signals'
import { surfaceOf, videoTimeIn } from './surface'

export type GestureHit = { element: HTMLElement; score: number }

export type GestureReading = {
  hits: GestureHit[]
  surface: GestureSurface
  circledText: string
  videoTime?: number
}

const MAX_RANKED_CANDIDATES = 5
const MAX_PATH_SAMPLES = 12
const GRID_SPACING_PX = 16
const MAX_GRID_SAMPLES = 300
const CONTAINMENT_GRID_SIZE = 4
const MIN_CONTAINMENT_SCORE = 0.3
const MAX_AREA_RATIO_TO_GESTURE = 6
const REPRESENTATIVE_SCORE_TOLERANCE = 0.15
const MIN_LINE_SCORE = 0.15
const UNDERLINE_LIFT_PX = 10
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

function resolvePoint(stack: Element[]): GestureHit[] {
  const element = stack.find((candidate) => !IGNORED_TAGS.has(candidate.tagName)) as
    HTMLElement | undefined
  if (!element || !isVisible(element)) return []
  return [{ element, score: 1 }]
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
  return boxArea(element.getBoundingClientRect())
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

function findClosestAncestor(ancestors: GestureHit[]): GestureHit | undefined {
  return ancestors.find(
    (candidate) =>
      !ancestors.some((other) => other !== candidate && candidate.element.contains(other.element)),
  )
}

function buildGroupTree(group: GestureHit[]) {
  const roots: GestureHit[] = []
  const childrenOf = new Map<HTMLElement, GestureHit[]>()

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
  candidate: GestureHit,
  childrenOf: Map<HTMLElement, GestureHit[]>,
): GestureHit[] {
  const children = childrenOf.get(candidate.element)
  if (!children || children.length === 0) return [candidate]

  const descended = children.flatMap((child) => selectRepresentatives(child, childrenOf))
  const bestDescendedScore = Math.max(...descended.map((result) => result.score))

  if (candidate.score >= bestDescendedScore - REPRESENTATIVE_SCORE_TOLERANCE) return [candidate]
  return descended
}

function groupCandidates(candidates: GestureHit[]): GestureHit[] {
  const parent = candidates.map((_, index) => index)

  for (let i = 0; i < candidates.length; i++) {
    for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i]
      const b = candidates[j]
      if (!a || !b) continue
      if (a.element.contains(b.element) || b.element.contains(a.element)) union(parent, i, j)
    }
  }

  const groups = new Map<number, GestureHit[]>()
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

function regionSamples(polygon: GesturePoint[], rect: GestureRect): Array<[number, number]> {
  const center = centroid(polygon)
  return [
    ...sampleAlongPath(polygon).map((point): [number, number] => [point.x, point.y]),
    ...interiorGridPoints(rect, polygon),
    [center.x, center.y],
  ]
}

function isOnScreen([x, y]: [number, number]): boolean {
  return x >= 0 && y >= 0 && x <= window.innerWidth && y <= window.innerHeight
}

function stacksAt(samples: Array<[number, number]>): Element[][] {
  return samples.filter(isOnScreen).map(([x, y]) => deepElementsFromPoint(x, y))
}

function resolveRegion(
  stacks: Element[][],
  polygon: GesturePoint[],
  rect: GestureRect,
): GestureHit[] {
  const seen = new Set<HTMLElement>()
  for (const stack of stacks) {
    for (const element of stack as HTMLElement[]) {
      if (!IGNORED_TAGS.has(element.tagName)) seen.add(element)
    }
  }

  const maxCandidateArea = rect.width * rect.height * MAX_AREA_RATIO_TO_GESTURE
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

  return rank(groupCandidates(scored), MIN_CONTAINMENT_SCORE)
}

function rank(hits: GestureHit[], minScore: number): GestureHit[] {
  return hits
    .filter((candidate) => candidate.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RANKED_CANDIDATES)
}

function lineSamples(path: GesturePoint[]): Array<[number, number]> {
  return sampleAlongPath(path).flatMap((point): Array<[number, number]> => [
    [point.x, point.y],
    [point.x, point.y - UNDERLINE_LIFT_PX],
  ])
}

function resolveLine(stacks: Element[][]): GestureHit[] {
  const signalCache = new WeakMap<HTMLElement, boolean>()
  const hits = new Map<HTMLElement, number>()
  for (const stack of stacks as HTMLElement[][]) {
    const element = stack.find(
      (candidate) =>
        !IGNORED_TAGS.has(candidate.tagName) &&
        isVisible(candidate) &&
        hasIdentifyingSignal(candidate, signalCache),
    )
    if (element) hits.set(element, (hits.get(element) ?? 0) + 1)
  }
  const total = Math.max(1, stacks.length)
  const scored = Array.from(hits, ([element, count]) => ({ element, score: count / total }))
  return rank(groupCandidates(scored), MIN_LINE_SCORE)
}

function readStacks(stacks: Element[][], hits: GestureHit[], rect: GestureRect, test: WordTest) {
  const roots = textRoots(stacks, IGNORED_TAGS)
  return {
    hits,
    surface: surfaceOf(stacks),
    circledText: circledText(roots, rect, test),
    videoTime: videoTimeIn(stacks),
  }
}

export function readGesture(classification: GestureClassification): GestureReading | null {
  switch (classification.kind) {
    case 'point': {
      const { x, y } = classification
      const stacks = [deepElementsFromPoint(x, y)]
      const rect = { left: x, top: y, width: 0, height: 0 }
      return readStacks(stacks, resolvePoint(stacks[0]!), rect, underPoint({ x, y }))
    }
    case 'region': {
      const { polygon, rect } = classification
      const stacks = stacksAt(regionSamples(polygon, rect))
      return readStacks(stacks, resolveRegion(stacks, polygon, rect), rect, insidePolygon(polygon))
    }
    case 'line': {
      const { path, rect } = classification
      const stacks = stacksAt(lineSamples(path))
      return readStacks(stacks, resolveLine(stacks), rect, alongLine(path, rect))
    }
    default:
      return null
  }
}
