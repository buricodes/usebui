import { isRecord } from '@/lib/backendError'
import { valuesOf } from '@/lib/valuesOf'
import type { PanelPartKind } from '@/types/api/models.generated'

import type { PanelPart } from './panelPart'

const PART_KINDS = valuesOf<PanelPartKind>({
  heading: true,
  paragraph: true,
  list: true,
  points: true,
  items: true,
  gallery: true,
  table: true,
  chart: true,
  metric: true,
  steps: true,
  callout: true,
  choices: true,
  suggestions: true,
})

export function toPanelPart(raw: unknown): PanelPart | null {
  if (!isRecord(raw) || !(PART_KINDS as unknown[]).includes(raw.kind)) return null
  const part: unknown = raw
  return part as PanelPart
}
