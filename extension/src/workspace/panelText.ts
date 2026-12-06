import type { ChartPart, PanelCitation, TablePart } from '@/types/api/models.generated'

import type { Citations } from './panelRun'
import type { PanelPart, PartOf } from './parts/panelPart'
import { replaceCitations } from './parts/textRuns'

const STEP_MARKS = { done: '[x]', active: '[~]', pending: '[ ]' }
const CALLOUT_LABELS = { tip: 'Tip', note: 'Note', warning: 'Heads up' }

function markdownTable(columns: string[], rows: string[][]): string {
  const clean = (cell: string) => cell.replaceAll('|', '\\|').replaceAll('\n', ' ')
  const line = (cells: string[]) => `| ${cells.map(clean).join(' | ')} |`
  return [line(columns), line(columns.map(() => '---')), ...rows.map(line)].join('\n')
}

function chartTable(part: ChartPart): string {
  const columns = ['', ...part.series.map((series) => series.name || part.title)]
  const rows = part.labels.map((label, index) => [
    label,
    ...part.series.map((series) => String(series.values[index] ?? '')),
  ])
  return `**${part.title}**${part.unit ? ` (${part.unit})` : ''}\n\n${markdownTable(columns, rows)}`
}

function tableMarkdown(part: TablePart): string {
  const table = markdownTable(part.columns, part.rows)
  return part.caption ? `**${part.caption}**\n\n${table}` : table
}

function metricMarkdown(part: PartOf<'metric'>): string {
  const head = `**${part.label}:** ${part.value}${part.unit ? ` ${part.unit}` : ''}${part.badge ? ` (${part.badge})` : ''}`
  const lines = [
    head,
    ...(part.breakdown ?? []).map((figure) => `- ${figure.label}: ${figure.value}`),
  ]
  if (part.note) lines.push(part.note)
  return lines.join('\n')
}

function itemsMarkdown(part: PartOf<'items'>): string {
  return part.items
    .map((item) => {
      const title = item.url ? `[${item.title}](${item.url})` : item.title
      const lines = [`### ${title}`]
      if (item.chip) lines.push(`*${item.chip}*`)
      if (item.image) lines.push(`![${item.title}](${item.image})`)
      if (item.text) lines.push(item.text)
      return lines.join('\n\n')
    })
    .join('\n\n')
}

const TO_MARKDOWN: { [K in PanelPart['kind']]: (part: PartOf<K>) => string } = {
  heading: (part) => `## ${part.text}`,
  paragraph: (part) => part.text,
  list: (part) =>
    part.items
      .map((item, index) => (part.ordered ? `${index + 1}. ${item}` : `- ${item}`))
      .join('\n'),
  points: (part) => part.items.map((point) => `- **${point.label}:** ${point.text}`).join('\n'),
  items: itemsMarkdown,
  gallery: (part) =>
    part.images.map((image) => `![${image.caption ?? ''}](${image.src})`).join('\n'),
  table: tableMarkdown,
  chart: chartTable,
  metric: metricMarkdown,
  steps: (part) =>
    [
      ...(part.title ? [`**${part.title}**`] : []),
      ...part.items.map((step) => `- ${STEP_MARKS[step.status]} ${step.name}`),
    ].join('\n'),
  callout: (part) => `> **${CALLOUT_LABELS[part.tone]}:** ${part.text}`,
  choices: (part) =>
    [`**${part.question}**`, ...part.options.map((option) => `- ${option}`)].join('\n'),
  suggestions: () => '',
}

function citationLinks(ids: string[], citations: Citations): string {
  const links = ids.flatMap((id) => {
    const citation = citations[id]
    return citation ? [`[${citation.site}](${citation.url})`] : []
  })
  return links.length > 0 ? ` (${links.join(', ')})` : ''
}

export function partsToMarkdown(parts: PanelPart[], citations: Citations = {}): string {
  const markdown = parts
    .map((part) => (TO_MARKDOWN[part.kind] as (part: PanelPart) => string)(part))
    .filter((text) => text.trim() !== '')
    .join('\n\n')
  return replaceCitations(markdown, (ids) => citationLinks(ids, citations))
}

const SPOKEN_KINDS = new Set<PanelPart['kind']>([
  'heading',
  'paragraph',
  'list',
  'points',
  'callout',
])

export function partsToSpeech(parts: PanelPart[]): string {
  return partsToMarkdown(parts.filter((part) => SPOKEN_KINDS.has(part.kind)))
    .replace(/\*\*|^#+ |^> |^- /gm, '')
    .replace(/\n+/g, ' ')
    .trim()
}

function webSourcesMarkdown(pages: PanelCitation[]): string {
  if (pages.length === 0) return ''
  const lines = pages.map((page) => `- [${page.title}](${page.url})`)
  return ['**Searched the web**', ...lines].join('\n')
}

export function panelMarkdown(
  parts: PanelPart[],
  citations: Citations,
  web: PanelCitation[],
): string {
  return [partsToMarkdown(parts, citations), webSourcesMarkdown(web)]
    .filter((text) => text !== '')
    .join('\n\n')
}
