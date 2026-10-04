import type { ContextNode } from '@/types/browserContext'

import type { HistoryEntry } from './jevTypes'

const MAX_RESTORES = 1

export type FieldValues = Map<string, { label: string; value: string }>

export type LostField = { ref: string; label: string; setTo: string; nowAt: string }

type Entry = {
  label: string
  original: string
  value: string
  causes: HistoryEntry[]
  lost: boolean
  restores: number
}

export function readFieldValues(tree: ContextNode): FieldValues {
  const values: FieldValues = new Map()
  const visit = (node: ContextNode) => {
    if (node.ref && node.value !== undefined) {
      values.set(node.ref, { label: node.name ?? node.placeholder ?? node.role, value: node.value })
    }
    for (const child of node.children ?? []) visit(child)
  }
  visit(tree)
  return values
}

export function describeLostField(field: LostField): string {
  return `value lost: "${field.label}" (${field.ref}) is back to "${field.nowAt}" after Bui set it to "${field.setTo}", so it needs setting again`
}

export class FieldLedger {
  private readonly entries = new Map<string, Entry>()

  record(
    before: FieldValues,
    after: FieldValues,
    actedRef: string | undefined,
    cause: HistoryEntry,
    submitted: boolean,
  ): LostField[] {
    const lost: LostField[] = []
    for (const [ref, now] of after) {
      const was = before.get(ref)?.value ?? ''
      const entry = this.entries.get(ref)
      if (!entry) {
        if (now.value !== was)
          this.entries.set(ref, this.newEntry(now.label, was, now.value, cause))
        continue
      }
      if (now.value === entry.value) continue
      const reverted = entry.original !== '' && now.value === entry.original
      if (reverted && ref !== actedRef && !submitted && !entry.lost) {
        lost.push({ ref, label: entry.label, setTo: entry.value, nowAt: now.value })
        entry.lost = true
        entry.value = now.value
        continue
      }
      entry.value = now.value
      entry.causes.push(cause)
      if (!reverted) entry.lost = false
    }
    return lost
  }

  undoneSteps(field: LostField): HistoryEntry[] {
    const entry = this.entries.get(field.ref)
    if (!entry || entry.restores >= MAX_RESTORES) return []
    entry.restores += 1
    const causes = entry.causes
    entry.causes = []
    return causes
  }

  firstLost(): string | undefined {
    for (const entry of this.entries.values()) if (entry.lost) return entry.label
    return undefined
  }

  private newEntry(label: string, original: string, value: string, cause: HistoryEntry): Entry {
    return { label, original, value, causes: [cause], lost: false, restores: 0 }
  }
}
