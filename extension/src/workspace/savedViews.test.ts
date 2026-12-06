import { describe, expect, it } from 'vitest'

import { startConversation } from '@/session/savedConversation'

import { allPanelViews, emptyView, savedPanelOf } from './savedViews'

describe('allPanelViews', () => {
  const source = { title: 'Shop', host: 'shop.test' }
  const saved = (id: string, at: number) => ({ id, goal: id, at, parts: [], source })

  it('lists every saved panel oldest first, then the live ones, with the live copy winning', () => {
    const conversations = [
      { ...startConversation('c2', source, 1), panels: [saved('b', 5)] },
      { ...startConversation('c1', source, 1), panels: [saved('a', 2), saved('live', 3)] },
    ]
    const live = {
      ...savedPanelOf({ ...emptyView('h'), id: 'live' }, 0),
      status: 'building' as const,
      citations: {},
      web: [],
      read: [],
    }
    const views = allPanelViews(conversations, [live])
    expect(views.map((view) => [view.id, view.status])).toEqual([
      ['a', 'ready'],
      ['b', 'ready'],
      ['live', 'building'],
    ])
  })

  it('opens panels saved before citations existed', () => {
    const conversations = [{ ...startConversation('c3', source, 1), panels: [saved('old', 2)] }]
    expect(allPanelViews(conversations, [])[0]?.citations).toEqual({})
  })
})
