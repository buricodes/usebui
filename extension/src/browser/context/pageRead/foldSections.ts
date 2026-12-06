import type { PageSection } from '@/types/api/models.generated'

export type PageLine = { text: string; heading: boolean }

export type FoldedSections = { sections: PageSection[]; truncated: boolean }

export function foldSections(lines: PageLine[], maxChars: number): FoldedSections {
  const sections: PageSection[] = []
  let current: PageSection = { text: '' }
  let used = 0

  for (const line of lines) {
    if (used + line.text.length > maxChars) {
      if (current.text || current.heading) sections.push(current)
      return { sections, truncated: true }
    }
    used += line.text.length
    if (line.heading) {
      if (current.text || current.heading) sections.push(current)
      current = { heading: line.text, text: '' }
    } else {
      current.text = current.text ? `${current.text}\n${line.text}` : line.text
    }
  }

  if (current.text || current.heading) sections.push(current)
  return { sections, truncated: false }
}
