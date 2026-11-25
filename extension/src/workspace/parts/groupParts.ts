import type { PanelPart } from './panelPart'

export type PartGroup =
  | { kind: 'row'; parts: PanelPart[] }
  | { kind: 'single'; part: PanelPart }
  | { kind: 'pair'; side: PanelPart[]; visual: PanelPart }

const ROW_KINDS = new Set<PanelPart['kind']>(['metric'])
const PROSE_KINDS = new Set<PanelPart['kind']>(['paragraph', 'points', 'list', 'callout'])
const MAX_SIDE = 3

function pairUp(groups: PartGroup[], visual: PanelPart): boolean {
  const side: PanelPart[] = []
  while (side.length < MAX_SIDE) {
    const last = groups[groups.length - 1]
    if (last?.kind !== 'single' || !PROSE_KINDS.has(last.part.kind)) break
    side.unshift(last.part)
    groups.pop()
  }
  if (side.length === 0) return false
  groups.push({ kind: 'pair', side, visual })
  return true
}

export function groupParts(parts: PanelPart[]): PartGroup[] {
  const groups: PartGroup[] = []
  for (const part of parts) {
    const last = groups[groups.length - 1]
    if (ROW_KINDS.has(part.kind) && last?.kind === 'row' && last.parts[0]?.kind === part.kind) {
      last.parts.push(part)
    } else if (ROW_KINDS.has(part.kind)) {
      groups.push({ kind: 'row', parts: [part] })
    } else if (part.kind === 'chart' && pairUp(groups, part)) {
      continue
    } else {
      groups.push({ kind: 'single', part })
    }
  }
  return groups
}

export function groupStarts(groups: PartGroup[]): number[] {
  const sizes = groups.map(groupSize)
  return sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0))
}

function groupSize(group: PartGroup): number {
  if (group.kind === 'single') return 1
  if (group.kind === 'pair') return group.side.length + 1
  return group.parts.length
}
