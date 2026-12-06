function collectFromPoint(
  root: Document | ShadowRoot,
  x: number,
  y: number,
  stack: Element[],
  seen: Set<Element>,
) {
  for (const element of root.elementsFromPoint(x, y)) {
    if (seen.has(element)) continue
    seen.add(element)
    if (element.shadowRoot) collectFromPoint(element.shadowRoot, x, y, stack, seen)
    stack.push(element)
  }
}

export function deepElementsFromPoint(x: number, y: number): Element[] {
  const stack: Element[] = []
  collectFromPoint(document, x, y, stack, new Set())
  return stack
}

export function textRoots(stacks: Element[][], ignoredTags: Set<string>): Element[] {
  const tops = new Set<Element>()
  for (const stack of stacks) {
    const top = stack.find((element) => !ignoredTags.has(element.tagName))
    if (top) tops.add(top)
  }
  return Array.from(tops).filter(
    (root) => !Array.from(tops).some((other) => other !== root && other.contains(root)),
  )
}
