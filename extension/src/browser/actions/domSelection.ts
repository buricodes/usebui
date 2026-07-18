export type Rect = { left: number; top: number; width: number; height: number }
export type DragSelection = { rect: Rect; text: string; html: string }

type CachedCandidate = { element: HTMLElement; rect: DOMRect }

function rectsIntersect(a: DOMRect, b: Rect): boolean {
  const bRight = b.left + b.width
  const bBottom = b.top + b.height
  return !(a.right < b.left || a.left > bRight || a.bottom < b.top || a.top > bBottom)
}

function closestCommonAncestor(elements: HTMLElement[]): HTMLElement | null {
  const [first, ...rest] = elements
  let ancestor: HTMLElement | null = first ?? null

  for (const element of rest) {
    while (ancestor && !ancestor.contains(element)) {
      ancestor = ancestor.parentElement
    }
  }

  return ancestor
}

export function collectLeafCandidates(): CachedCandidate[] {
  const candidates: CachedCandidate[] = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT)
  let node = walker.nextNode() as HTMLElement | null

  while (node) {
    const isLeaf = node.children.length === 0
    const hasContent = node.tagName === 'IMG' || Boolean(node.textContent?.trim())
    if (isLeaf && hasContent) {
      const rect = node.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) candidates.push({ element: node, rect })
    }
    node = walker.nextNode() as HTMLElement | null
  }

  return candidates
}

export function collectSelection(
  candidates: CachedCandidate[],
  dragRect: Rect,
): DragSelection | null {
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  const texts: string[] = []
  const elements: HTMLElement[] = []

  candidates.forEach(({ element, rect: elementRect }) => {
    if (!rectsIntersect(elementRect, dragRect)) return
    left = Math.min(left, elementRect.left)
    top = Math.min(top, elementRect.top)
    right = Math.max(right, elementRect.right)
    bottom = Math.max(bottom, elementRect.bottom)
    const text = element.textContent?.trim()
    if (text) texts.push(text)
    elements.push(element)
  })

  if (left > right) return null

  const ancestor = closestCommonAncestor(elements)
  return {
    rect: { left, top, width: right - left, height: bottom - top },
    text: texts.join(' '),
    html: ancestor?.outerHTML ?? '',
  }
}
