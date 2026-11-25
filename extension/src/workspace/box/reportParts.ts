import type { CardImage } from '@/execution/fast/taskCards'

import type { PanelPart } from '../parts/panelPart'

const TABLE_LINE = /^\s*\|.*\|\s*$/
const DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/
const HEADING = /^#{1,4}\s+(.*)$/
const VERDICT = /^(recommendation|verdict|bottom line|my pick|the pick)\s*:\s*(.+)$/i
const LINK_LINE = /^(.{1,60}?):\s*(https?:\/\/\S+)\s*$/
const SHORT_TITLE = 48

function cellsOf(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

function tableOf(lines: string[]): PanelPart {
  const rows = lines.filter((line) => !DIVIDER.test(line)).map(cellsOf)
  const [columns = [], ...body] = rows
  return {
    kind: 'table',
    columns: columns.map((column, index) => column || (index === 0 ? ' ' : '')),
    rows: body,
  }
}

function headingText(line: string): string {
  return line
    .trim()
    .replace(/^(\*\*|__)(.+)\1$/, '$2')
    .trim()
}

function flushText(text: string[], parts: PanelPart[]) {
  const joined = text.join('\n').trim()
  if (joined) parts.push({ kind: 'paragraph', text: joined })
  text.length = 0
}

function isTitleLine(line: string, rest: string[]): boolean {
  const next = rest.find((later) => later.trim() !== '')
  const trimmed = line.trim()
  return (
    trimmed.length > 0 &&
    trimmed.length <= SHORT_TITLE &&
    !/[.:;,]$/.test(trimmed) &&
    !/:\s+\S/.test(trimmed) &&
    next !== undefined &&
    !LINK_LINE.test(line) &&
    !TABLE_LINE.test(line)
  )
}

function linkItems(lines: string[], from: number): { part: PanelPart; next: number } | null {
  const items = []
  let index = from
  for (
    let match = LINK_LINE.exec(lines[index] ?? '');
    match;
    match = LINK_LINE.exec(lines[index] ?? '')
  ) {
    items.push({ title: match[1]?.trim() ?? '', url: match[2] ?? '' })
    index++
  }
  return items.length > 0 ? { part: { kind: 'items', items }, next: index - 1 } : null
}

function tableBlock(lines: string[], from: number): { lines: string[]; next: number } {
  let index = from
  while (index < lines.length && TABLE_LINE.test(lines[index] ?? '')) index++
  return { lines: lines.slice(from, index), next: index - 1 }
}

export function reportParts(report: string): PanelPart[] {
  const parts: PanelPart[] = []
  const text: string[] = []
  const lines = report.split('\n')
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? ''
    const heading = HEADING.exec(line)
    const verdict = VERDICT.exec(line.trim())
    const links = LINK_LINE.test(line) ? linkItems(lines, index) : null
    if (links) {
      flushText(text, parts)
      parts.push(links.part)
      index = links.next
    } else if (verdict) {
      flushText(text, parts)
      parts.push({ kind: 'callout', tone: 'tip', text: verdict[2] ?? '' })
    } else if (!heading && isTitleLine(line, lines.slice(index + 1))) {
      flushText(text, parts)
      parts.push({ kind: 'heading', text: headingText(line) })
    } else if (TABLE_LINE.test(line)) {
      flushText(text, parts)
      const block = tableBlock(lines, index)
      parts.push(tableOf(block.lines))
      index = block.next
    } else if (heading) {
      flushText(text, parts)
      parts.push({ kind: 'heading', text: headingText(heading[1] ?? '') })
    } else {
      text.push(line)
    }
  }
  flushText(text, parts)
  return parts
}

export function withGallery(parts: PanelPart[], images: CardImage[] | undefined): PanelPart[] {
  if (!images || images.length === 0) return parts
  const gallery: PanelPart = {
    kind: 'gallery',
    images: images.map((image) => ({ src: image.src, caption: image.title, url: image.url })),
  }
  return [gallery, ...parts]
}
