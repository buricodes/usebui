import { describe, expect, it } from 'vitest'

import { startConversation } from '@/session/savedConversation'

import { panelChangeFor, reopenTarget, savedPanelOf, viewsOfConversation } from './savedViews'

describe('viewsOfConversation', () => {
  const source = { title: 'Shop', host: 'shop.test' }

  it('turns saved panels into finished views carrying the conversation', () => {
    const conversation = {
      ...startConversation('c1', { title: 'Shop', host: 'shop.test' }, 1),
      turns: [{ user: 'hi', bui: 'hello', page: 'Shop' }],
      panels: [
        savedPanelOf(
          {
            id: 'p1',
            goal: 'compare',
            parts: [],
            citations: {},
            web: [],
            read: [],
            status: 'ready',
            source,
            conversation: [],
          },
          5,
        ),
      ],
    }
    const views = viewsOfConversation(conversation)
    expect(views.map((view) => [view.id, view.status, view.conversation.length])).toEqual([
      ['p1', 'ready', 1],
    ])
  })

  it('opens panels saved before citations existed', () => {
    const conversation = {
      ...startConversation('c3', { title: 'Shop', host: 'shop.test' }, 1),
      panels: [{ id: 'old', goal: 'g', at: 2, parts: [], source }],
    }
    expect(viewsOfConversation(conversation)[0]?.citations).toEqual({})
  })

  it('gives a talk only conversation one view that says it has no panels yet', () => {
    const views = viewsOfConversation(startConversation('c2', { title: 'Docs', host: 'd.test' }, 1))
    expect(views).toHaveLength(1)
    expect(views[0]?.parts[0]).toMatchObject({ kind: 'paragraph' })
  })
})

describe('reopenTarget', () => {
  it('prefers panels from this page, then the latest conversation with panels, then nothing', () => {
    const source = { title: 'Shop', host: 'shop.test' }
    const talkOnly = startConversation('c8', source, 2)
    const withPanels = {
      ...startConversation('c9', source, 1),
      panels: [{ id: 'p', goal: 'g', at: 1, parts: [], source }],
    }
    expect(reopenTarget(2, [talkOnly, withPanels]).kind).toBe('live')
    expect(reopenTarget(0, [talkOnly, withPanels])).toEqual({
      kind: 'saved',
      conversation: withPanels,
    })
    expect(reopenTarget(0, [talkOnly]).kind).toBe('empty')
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
