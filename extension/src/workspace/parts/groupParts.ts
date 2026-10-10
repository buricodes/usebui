import type { PanelPart } from './panelPart'

export type PartGroup = { kind: 'row'; parts: PanelPart[] } | { kind: 'single'; part: PanelPart }

const ROW_KINDS = new Set<PanelPart['kind']>(['metric'])

export function groupParts(parts: PanelPart[]): PartGroup[] {
  const groups: PartGroup[] = []
  for (const part of parts) {
    const last = groups[groups.length - 1]
    if (ROW_KINDS.has(part.kind) && last?.kind === 'row' && last.parts[0]?.kind === part.kind) {
      last.parts.push(part)
    } else if (ROW_KINDS.has(part.kind)) {
      groups.push({ kind: 'row', parts: [part] })
    } else {
      groups.push({ kind: 'single', part })
    }
  }
  return groups
}

export function groupStarts(groups: PartGroup[]): number[] {
  const sizes = groups.map((group) => (group.kind === 'single' ? 1 : group.parts.length))
  return sizes.map((_, index) => sizes.slice(0, index).reduce((sum, size) => sum + size, 0))
}
