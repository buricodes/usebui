import { centreOf, overlapArea } from '@/lib/geometry'
import type { Box, Point } from '@/lib/geometry'

import type { GesturePoint, GestureRect } from './classifyGesture'
import { isPointInPolygon } from './polygon'

export type WordTest = (word: DOMRect) => boolean

const MAX_WORDS = 80
const SEARCH_MARGIN_PX = 24
const POINT_TOLERANCE_PX = 2
const UNDERLINE_REACH_PX = 16
const WORD = /\S+/g

function searchBox(rect: GestureRect): Box {
  return {
    left: rect.left - SEARCH_MARGIN_PX,
    top: rect.top - SEARCH_MARGIN_PX,
    right: rect.left + rect.width + SEARCH_MARGIN_PX,
    bottom: rect.top + rect.height + SEARCH_MARGIN_PX,
  }
}

function textNodesNear(root: Node, area: Box): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  const nodes: Text[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    if (!node.textContent?.trim()) continue
    range.selectNodeContents(node)
    if (overlapArea(range.getBoundingClientRect(), area) > 0) nodes.push(node)
  }
  return nodes
}

function wordsOf(node: Text, test: WordTest, words: string[]) {
  const range = document.createRange()
  for (const match of (node.textContent ?? '').matchAll(WORD)) {
    if (words.length > MAX_WORDS) return
    range.setStart(node, match.index)
    range.setEnd(node, match.index + match[0].length)
    const box = range.getBoundingClientRect()
    if (box.width > 0 && test(box)) words.push(match[0])
  }
}

export function circledText(roots: Node[], rect: GestureRect, test: WordTest): string {
  const area = searchBox(rect)
  const words: string[] = []
  for (const root of roots) {
    for (const node of textNodesNear(root, area)) wordsOf(node, test, words)
  }
  if (words.length > MAX_WORDS) return words.slice(0, MAX_WORDS).join(' ') + ' …'
  return words.join(' ')
}

export function insidePolygon(polygon: GesturePoint[]): WordTest {
  return (word) => {
    const centre = centreOf(word)
    return isPointInPolygon(centre.x, centre.y, polygon)
  }
}

export function underPoint(point: Point): WordTest {
  return (word) =>
    point.x >= word.left - POINT_TOLERANCE_PX &&
    point.x <= word.right + POINT_TOLERANCE_PX &&
    point.y >= word.top - POINT_TOLERANCE_PX &&
    point.y <= word.bottom + POINT_TOLERANCE_PX
}

function nearestByX(path: GesturePoint[], x: number): GesturePoint | undefined {
  let nearest: GesturePoint | undefined
  for (const point of path) {
    if (!nearest || Math.abs(point.x - x) < Math.abs(nearest.x - x)) nearest = point
  }
  return nearest
}

export function alongLine(path: GesturePoint[], rect: GestureRect): WordTest {
  return (word) => {
    const centre = centreOf(word)
    if (centre.x < rect.left || centre.x > rect.left + rect.width) return false
    const stroke = nearestByX(path, centre.x)
    if (!stroke) return false
    return stroke.y >= word.top + word.height * 0.3 && stroke.y <= word.bottom + UNDERLINE_REACH_PX
  }
}
