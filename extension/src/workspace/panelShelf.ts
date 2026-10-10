import type { KeptPanel, KeptPanelPart } from '@/types/api/models.generated'
import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

import type { PanelPart } from './parts/panelPart'
import { timeAgo } from './shell/timeAgo'

const MAX_PANELS = 10
const MAX_PARTS = 8
const LABEL_CHARS = 90

export type PanelTarget = { conversationId: string; panelId: string; partIndex?: number }

export type PanelShelf = { panels: KeptPanel[]; targets: Record<string, PanelTarget> }

const PART_LABELS: Partial<{
  [K in PanelPart['kind']]: (part: Extract<PanelPart, { kind: K }>) => string
}> = {
  heading: (part) => part.text,
  table: (part) => `${part.caption ?? part.columns.join(', ')}, ${part.rows.length} rows`,
  chart: (part) => part.title,
  items: (part) =>
    `${part.items.length}: ${part.items
      .slice(0, 4)
      .map((item) => item.title)
      .join(', ')}`,
  metric: (part) => `${part.label} ${part.value}${part.unit ? ` ${part.unit}` : ''}`,
  gallery: (part) => `${part.images.length} images`,
  steps: (part) => part.title ?? `${part.items.length} steps`,
  points: (part) => part.items.map((point) => point.label).join(', '),
}

function labelOf(part: PanelPart): string | null {
  const label = (PART_LABELS[part.kind] as ((part: PanelPart) => string) | undefined)?.(part)
  return label ? label.slice(0, LABEL_CHARS) : null
}

function keptParts(ref: string, panel: SavedPanel): KeptPanelPart[] {
  return panel.parts
    .map((part, index) => ({ part, index, label: labelOf(part) }))
    .filter(
      (entry): entry is { part: PanelPart; index: number; label: string } => entry.label !== null,
    )
    .slice(0, MAX_PARTS)
    .map(({ part, index, label }) => ({ ref: `${ref}.${index + 1}`, kind: part.kind, label }))
}

export function buildPanelShelf(conversations: SavedConversation[], now: number): PanelShelf {
  const recent = conversations
    .flatMap((conversation) => conversation.panels.map((panel) => ({ conversation, panel })))
    .sort((a, b) => b.panel.at - a.panel.at)
    .slice(0, MAX_PANELS)
  const shelf: PanelShelf = { panels: [], targets: {} }
  recent.forEach(({ conversation, panel }, index) => {
    const ref = `P${index + 1}`
    const parts = keptParts(ref, panel)
    shelf.panels.push({
      ref,
      goal: panel.goal,
      ago: timeAgo(panel.at, now),
      page: panel.source.title,
      parts,
    })
    shelf.targets[ref] = { conversationId: conversation.id, panelId: panel.id }
    parts.forEach((part) => {
      const partIndex = Number(part.ref.split('.')[1]) - 1
      shelf.targets[part.ref] = { conversationId: conversation.id, panelId: panel.id, partIndex }
    })
  })
  return shelf
}
