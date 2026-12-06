import { useState } from 'react'

import type { Memory } from '@/types/api/models.generated'

import { Button, Text } from '../kit'
import { memoryGroups, savedAt, siteOf } from '../shell/memoryGroups'
import { timeAgo } from '../shell/timeAgo'
import { BackIcon } from './boxIcons'

export type RememberedProps = {
  memories: Memory[] | null
  problem: string | null
  onForget: (id: number) => void
}

function savedLine(memory: Memory): string {
  const site = siteOf(memory)
  const when = timeAgo(savedAt(memory), Date.now())
  return site ? `Saved from ${site} · ${when}` : `Saved ${when}`
}

function MemoryEntry({ memory, onForget }: { memory: Memory; onForget: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <div className="group flex items-start gap-4 border-b border-solid border-white/7 py-3 last:border-b-0">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Text variant="smallEmphasis" tone="muted">
          {memory.title}
        </Text>
        <Text
          as="p"
          variant="body"
          tone="strong"
          className="break-words whitespace-pre-wrap select-text"
        >
          {memory.content}
        </Text>
        <Text variant="meta" tone="faint">
          {savedLine(memory)}
        </Text>
      </div>
      <Button
        variant="ghost"
        aria-label={sure ? `Forget ${memory.title} for good` : `Forget ${memory.title}`}
        className={sure ? '' : 'opacity-50 group-hover:opacity-100 focus-visible:opacity-100'}
        onClick={sure ? onForget : () => setSure(true)}
        onBlur={() => setSure(false)}
      >
        {sure ? 'Forget for good' : 'Forget'}
      </Button>
    </div>
  )
}

export function RememberedView({
  memories,
  problem,
  onForget,
  onBack,
}: RememberedProps & { onBack: () => void }) {
  const groups = memoryGroups(memories ?? [])
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 pt-5 pb-3">
      <Button variant="ghost" onClick={onBack} className="flex w-fit items-center gap-1.5 px-0">
        <BackIcon />
        Settings
      </Button>
      <Text as="h3" variant="heading" tone="strong" className="pt-3">
        What Bui remembers
      </Text>
      <Text as="p" variant="small" tone="muted" className="pt-1">
        Bui uses these to help you faster. Forget anything, any time.
      </Text>
      {problem && (
        <Text as="p" variant="small" tone="body" className="pt-3">
          {problem}
        </Text>
      )}
      {groups.length === 0 && !problem && (
        <Text as="p" variant="small" tone="faint" className="pt-6">
          Nothing yet. Say "remember that" and Bui keeps it here.
        </Text>
      )}
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col pt-6">
          <Text variant="label" tone="faint">
            {group.label}
          </Text>
          {[...group.memories]
            .sort((a, b) => savedAt(b) - savedAt(a))
            .map((memory) => (
              <MemoryEntry key={memory.id} memory={memory} onForget={() => onForget(memory.id)} />
            ))}
        </div>
      ))}
    </div>
  )
}
