import { describe, expect, it } from 'vitest'

import type { Memory } from '@/types/api/models.generated'

import { memoryGroups, siteOf } from './memoryGroups'

const memory = (id: number, kind: Memory['kind'], personal = false): Memory => ({
  id,
  kind,
  personal,
  title: `m${id}`,
  content: 'c',
  createdAt: '2026-10-10T10:00:00Z',
  updatedAt: '2026-10-10T10:00:00Z',
})

describe('memoryGroups', () => {
  it('puts personal details first, then each kind, and leaves out empty groups', () => {
    const groups = memoryGroups([
      memory(1, 'item'),
      memory(2, 'about_me', true),
      memory(3, 'contact', true),
      memory(4, 'snippet'),
      memory(5, 'item'),
      memory(6, 'preference', true),
    ])
    expect(groups.map((group) => [group.label, group.memories.map((m) => m.id)])).toEqual([
      ['Personal', [2]],
      ['Preferences', [6]],
      ['People', [3]],
      ['Saved items', [1, 5]],
      ['Snippets', [4]],
    ])
  })
})

describe('siteOf', () => {
  it('names the site a memory was saved from', () => {
    expect(siteOf({ ...memory(1, 'link'), sourceUrl: 'https://www.github.com/buricodes' })).toBe(
      'github.com',
    )
    expect(siteOf(memory(2, 'note'))).toBe('')
  })
})
