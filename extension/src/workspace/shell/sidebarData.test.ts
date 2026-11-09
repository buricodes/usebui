import { describe, expect, it } from 'vitest'

import { panelGlyph, panelOutline } from './sidebarData'

describe('panelOutline', () => {
  it('lists the panel headings in order', () => {
    expect(
      panelOutline([
        { kind: 'paragraph', text: 'Lead' },
        { kind: 'heading', text: 'Who can apply' },
        { kind: 'heading', text: 'How much you get' },
      ]),
    ).toEqual([
      { order: 0, text: 'Who can apply' },
      { order: 1, text: 'How much you get' },
    ])
  })
})

describe('panelGlyph', () => {
  it('shows what the panel mostly holds', () => {
    expect(panelGlyph([{ kind: 'paragraph', text: 'a' }])).toBe('text')
    expect(
      panelGlyph([
        { kind: 'chart', chart: 'bar', title: 't', labels: [], series: [] },
        { kind: 'table', columns: [], rows: [] },
      ]),
    ).toBe('table')
  })
})
