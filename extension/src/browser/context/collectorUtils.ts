const MAX_ITEMS_PER_CATEGORY = 25

export function prioritizeByViewport(elements: HTMLElement[]): HTMLElement[] {
  const viewportHeight = window.innerHeight
  const inView: HTMLElement[] = []
  const outOfView: HTMLElement[] = []

  for (const element of elements) {
    const rect = element.getBoundingClientRect()
    if (rect.bottom >= 0 && rect.top <= viewportHeight) inView.push(element)
    else outOfView.push(element)
  }

  return [...inView, ...outOfView]
}

export function capUniqueTexts(texts: string[], limit = MAX_ITEMS_PER_CATEGORY): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const rawText of texts) {
    const text = rawText.trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    result.push(text)
    if (result.length >= limit) break
  }

  return result
}

export function capUniqueLabeled<T extends { label: string }>(
  items: T[],
  limit = MAX_ITEMS_PER_CATEGORY,
): T[] {
  const seen = new Set<string>()
  const result: T[] = []

  for (const item of items) {
    const label = item.label.trim()
    if (!label || seen.has(label)) continue
    seen.add(label)
    result.push({ ...item, label })
    if (result.length >= limit) break
  }

  return result
}
