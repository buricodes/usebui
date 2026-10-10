import { hostOf } from '@/lib/hostOf'
import type { Memory, MemoryKind } from '@/types/api/models.generated'

export type MemoryGroup = { id: string; label: string; kind: MemoryKind; memories: Memory[] }

type GroupRule = Omit<MemoryGroup, 'memories'> & { holds: (memory: Memory) => boolean }

const byKind = (kind: MemoryKind) => (memory: Memory) => memory.kind === kind

const OWN_GROUP = new Set<MemoryKind>(['preference', 'contact'])

const isPersonal = (memory: Memory) =>
  memory.kind === 'about_me' || (memory.personal && !OWN_GROUP.has(memory.kind))

const GROUP_RULES: GroupRule[] = [
  { id: 'personal', label: 'Personal', kind: 'about_me', holds: isPersonal },
  { id: 'preference', label: 'Preferences', kind: 'preference', holds: byKind('preference') },
  { id: 'contact', label: 'People', kind: 'contact', holds: byKind('contact') },
  { id: 'item', label: 'Saved items', kind: 'item', holds: byKind('item') },
  { id: 'snippet', label: 'Snippets', kind: 'snippet', holds: byKind('snippet') },
  { id: 'link', label: 'Links', kind: 'link', holds: byKind('link') },
  { id: 'note', label: 'Notes', kind: 'note', holds: () => true },
]

const groupOf = (memory: Memory) => GROUP_RULES.findIndex((rule) => rule.holds(memory))

export function memoryGroups(memories: Memory[]): MemoryGroup[] {
  return GROUP_RULES.map(({ id, label, kind }, index) => ({
    id,
    label,
    kind,
    memories: memories.filter((memory) => groupOf(memory) === index),
  })).filter((group) => group.memories.length > 0)
}

export function savedAt(memory: Memory): number {
  return Date.parse(String(memory.updatedAt)) || 0
}

export function siteOf(memory: Memory): string {
  return hostOf(memory.sourceUrl)
}
