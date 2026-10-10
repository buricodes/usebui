import { describe, expect, it } from 'vitest'

import { startConversation } from '@/session/savedConversation'

import { buildPanelShelf } from './panelShelf'

const source = { title: 'Sales', host: 'shop.test' }

describe('buildPanelShelf', () => {
  it('lists the newest panels with refs for their main parts', () => {
    const conversation = {
      ...startConversation('c1', source, 1),
      panels: [
        {
          id: 'old',
          goal: 'Old one',
          at: 1_000,
          source,
          parts: [{ kind: 'paragraph' as const, text: 'skip me' }],
        },
        {
          id: 'new',
          goal: 'Sales table',
          at: 5_000,
          source,
          parts: [
            { kind: 'paragraph' as const, text: 'lead' },
            { kind: 'table' as const, caption: 'By region', columns: ['A'], rows: [['1'], ['2']] },
          ],
        },
      ],
    }
    const shelf = buildPanelShelf([conversation], 65_000)
    expect(shelf.panels.map((panel) => [panel.ref, panel.goal, panel.ago])).toEqual([
      ['P1', 'Sales table', '1 min ago'],
      ['P2', 'Old one', '1 min ago'],
    ])
    expect(shelf.panels[0]?.parts).toEqual([
      { ref: 'P1.2', kind: 'table', label: 'By region, 2 rows' },
    ])
    expect(shelf.targets['P1.2']).toEqual({ conversationId: 'c1', panelId: 'new', partIndex: 1 })
    expect(shelf.targets['P2']).toEqual({ conversationId: 'c1', panelId: 'old' })
  })
})
