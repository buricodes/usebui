import { useState } from 'react'

import type { Memory } from '@/types/api/models.generated'

import { Button, Text } from '../kit'
import type { MemoryGroup } from './memoryGroups'
import { savedAt, siteOf } from './memoryGroups'
import { timeAgo } from './timeAgo'

type MemoryPageProps = {
  group: MemoryGroup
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
    <div className="group flex items-start gap-4 border-b border-solid border-white/8 py-4 last:border-b-0">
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

export function MemoryPage({ group, problem, onForget }: MemoryPageProps) {
  const memories = [...group.memories].sort((a, b) => savedAt(b) - savedAt(a))
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-2">
      <Text as="h3" variant="title" tone="strong">
        {group.label}
      </Text>
      <Text as="p" variant="small" tone="muted">
        What you asked Bui to remember. Bui uses it when you ask, on any site.
      </Text>
      {problem && (
        <Text as="p" variant="small" tone="body">
          {problem}
        </Text>
      )}
      <div className="mt-2 flex flex-col">
        {memories.map((memory) => (
          <MemoryEntry key={memory.id} memory={memory} onForget={() => onForget(memory.id)} />
        ))}
      </div>
    </div>
  )
}
