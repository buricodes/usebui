import { describe, expect, it } from 'vitest'

import { addPanel, foldMemory, startConversation, upsertConversation } from './savedConversation'

const page = { title: 'Laptops', host: 'shop.test' }
const turn = (user: string) => ({ user, bui: `re ${user}`, page: 'Laptops' })

describe('foldMemory', () => {
  it('appends only the newest exchange and keeps every earlier one', () => {
    let conversation = startConversation('c1', page, 1)
    conversation = foldMemory(conversation, { summary: 's1', recentTurns: [turn('a')] }, 2)
    conversation = foldMemory(
      conversation,
      { summary: 's2', recentTurns: [turn('a'), turn('b')] },
      3,
    )
    conversation = foldMemory(
      conversation,
      { summary: 's2', recentTurns: [turn('a'), turn('b')] },
      4,
    )
    expect(conversation.turns.map((t) => t.user)).toEqual(['a', 'b'])
    expect(conversation.summary).toBe('s2')
    expect(conversation.updatedAt).toBe(3)
  })
})

describe('addPanel and upsertConversation', () => {
  it('replaces a panel with the same id in place and keeps the newest conversation first', () => {
    const source = { title: 't', host: 'h' }
    let first = startConversation('c1', page, 1)
    first = addPanel(first, { id: 'p1', goal: 'g', at: 5, parts: [], source })
    first = addPanel(first, { id: 'p2', goal: 'other', at: 6, parts: [], source })
    first = addPanel(first, { id: 'p1', goal: 'g2', at: 7, parts: [], source })
    const second = foldMemory(
      startConversation('c2', page, 2),
      { summary: '', recentTurns: [turn('x')] },
      9,
    )
    const empty = startConversation('c3', page, 10)
    const list = upsertConversation(
      upsertConversation(upsertConversation([], first), second),
      empty,
    )
    expect(first.panels.map((p) => p.goal)).toEqual(['g2', 'other'])
    expect(list.map((c) => c.id)).toEqual(['c2', 'c1'])
  })
})
