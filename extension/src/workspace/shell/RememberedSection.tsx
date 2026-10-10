import type { Memory } from '@/types/api/models.generated'

import { accentAt, Button, Text } from '../kit'
import { EmptyNote } from './EmptyNote'
import { MemoryGlyph } from './MemoryGlyph'
import { memoryGroups } from './memoryGroups'
import { SidebarSection } from './SidebarSection'

type RememberedSectionProps = {
  memories: Memory[] | null
  problem: string | null
  shownGroup: string | null
  onOpen: (groupId: string) => void
}

function emptyNote(memories: Memory[] | null, problem: string | null): string | null {
  if (problem && !memories?.length) return problem
  return memories?.length === 0 ? 'Say "remember this" and it lands here' : null
}

export function RememberedSection(props: RememberedSectionProps) {
  const { memories, problem, shownGroup, onOpen } = props
  const groups = memoryGroups(memories ?? [])
  const note = emptyNote(memories, problem)
  return (
    <SidebarSection label="Remembered" count={memories?.length}>
      {note && <EmptyNote>{note}</EmptyNote>}
      {groups.map((group, index) => (
        <Button
          key={group.id}
          variant="row"
          className={group.id === shownGroup ? 'bg-white/12' : ''}
          aria-current={group.id === shownGroup || undefined}
          onClick={() => onOpen(group.id)}
        >
          <MemoryGlyph kind={group.kind} tint={accentAt(index)} />
          <Text variant="small" tone="body" className="min-w-0 flex-1 truncate">
            {group.label}
          </Text>
          <Text variant="meta" tone="faint">
            {group.memories.length}
          </Text>
        </Button>
      ))}
    </SidebarSection>
  )
}
