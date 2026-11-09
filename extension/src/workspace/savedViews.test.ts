import { describe, expect, it } from 'vitest'

import { startConversation } from '@/session/savedConversation'

import { allPanelViews, emptyView, panelChangeFor, savedPanelOf } from './savedViews'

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

describe('panelChangeFor', () => {
  const source = { title: 'Shop', host: 'shop.test' }
  const panel = {
    id: 'p1',
    goal: 'laptops',
    at: 1,
    parts: [{ kind: 'heading' as const, text: 'Laptops' }],
    source,
  }
  const list = (currentId: string) => ({
    conversations: [{ ...startConversation('c1', source, 1), panels: [panel] }],
    currentId,
  })

  it('rebuilds a panel of this conversation in place, starting from what it holds', () => {
    const change = panelChangeFor({ conversationId: 'c1', panelId: 'p1' }, [], list('c1'))
    expect(change).toEqual({ id: 'p1', previous: expect.stringContaining('Laptops') })
  })

  it('makes a new panel from one kept in an earlier conversation', () => {
    const change = panelChangeFor({ conversationId: 'c1', panelId: 'p1' }, [], list('c2'))
    expect(change?.id).toBeUndefined()
    expect(change?.previous).toContain('Laptops')
  })

  it('changes nothing when the panel is gone', () => {
    expect(
      panelChangeFor({ conversationId: 'c1', panelId: 'gone' }, [], list('c1')),
    ).toBeUndefined()
  })
})
