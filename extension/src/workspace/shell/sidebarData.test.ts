import { describe, expect, it } from 'vitest'

import { panelGlyph, panelOutline, panelSources } from './sidebarData'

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

describe('panelSources', () => {
  it('puts this page first, then pages read, then the web, once each', () => {
    const read = { id: 's4', title: 'Aero 14', url: 'https://shop.test/aero', site: 'Shop' }
    const web = { id: 's9', title: 'Grants', url: 'https://gov.test/g', site: 'gov.test' }
    const rows = panelSources({
      source: { title: 'Laptops', host: 'shop.test', url: 'https://shop.test/list', site: 'Shop' },
      read: [read],
      web: [web, { ...web, id: 's10' }],
    })
    expect(rows.map((row) => [row.title, row.tag])).toEqual([
      ['Laptops', 'This page'],
      ['Aero 14', 'Read'],
      ['Grants', 'Web'],
    ])
  })

  it('leaves this page out when a saved panel has no address', () => {
    expect(panelSources({ source: { title: 'Old', host: 'h' }, read: [], web: [] })).toEqual([])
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
