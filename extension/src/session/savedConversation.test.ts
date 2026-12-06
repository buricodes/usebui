import { describe, expect, it } from 'vitest'

import {
  addPanel,
  keptConversations,
  startConversation,
  upsertConversation,
} from './savedConversation'

const page = { title: 'Laptops', host: 'shop.test' }
const source = { title: 't', host: 'h' }

describe('addPanel and upsertConversation', () => {
  it('replaces a panel with the same id in place and keeps the newest conversation first', () => {
    let first = startConversation('c1', page, 1)
    first = addPanel(first, { id: 'p1', goal: 'g', at: 5, parts: [], source })
    first = addPanel(first, { id: 'p2', goal: 'other', at: 6, parts: [], source })
    first = addPanel(first, { id: 'p1', goal: 'g2', at: 7, parts: [], source })
    const second = addPanel(startConversation('c2', page, 2), {
      id: 'p3',
      goal: 'x',
      at: 9,
      parts: [],
      source,
    })
    const empty = startConversation('c3', page, 10)
    const list = upsertConversation(
      upsertConversation(upsertConversation([], first), second),
      empty,
    )
    expect(first.panels.map((p) => p.goal)).toEqual(['g2', 'other'])
    expect(list.map((c) => c.id)).toEqual(['c2', 'c1'])
  })
})

describe('keptConversations', () => {
  it('drops spoken lines and conversations that made nothing', () => {
    const withPanel = addPanel(startConversation('c1', page, 1), {
      id: 'p1',
      goal: 'g',
      at: 2,
      parts: [],
      source,
    })
    const old = { ...withPanel, summary: 's', turns: [{ user: 'hi', bui: 'hello', page: 'p' }] }
    const talkOnly = {
      ...startConversation('c2', page, 3),
      turns: [{ user: 'a', bui: 'b', page: 'p' }],
    }
    const kept = keptConversations([old, talkOnly])
    expect(kept.map((c) => c.id)).toEqual(['c1'])
    expect(kept[0]).not.toHaveProperty('turns')
    expect(kept[0]).not.toHaveProperty('summary')
  })
})
