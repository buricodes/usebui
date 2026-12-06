import { truncate } from '@/lib/text'

import type { PanelPart } from '../parts/panelPart'
import { replaceCitations } from '../parts/textRuns'

const SNIPPET_CHARS = 180

export function snippetOf(parts: PanelPart[]): string | undefined {
  const paragraph = parts.find((part) => part.kind === 'paragraph')
  if (!paragraph || paragraph.kind !== 'paragraph') return undefined
  const plain = replaceCitations(paragraph.text, () => '')
    .replaceAll('**', '')
    .trim()
  return plain ? truncate(plain, SNIPPET_CHARS) : undefined
}

export type TodayCounts = { made: number; errands: number; said: number }

export function figuresOf(counts: TodayCounts): { label: string; value: string }[] {
  return [
    { label: 'In your library', value: String(counts.made) },
    { label: 'Errands done', value: String(counts.errands) },
    { label: 'Things said', value: String(counts.said) },
  ]
}
