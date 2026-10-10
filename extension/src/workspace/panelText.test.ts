import { describe, expect, it } from 'vitest'

import { panelMarkdown, partsToMarkdown, partsToSpeech } from './panelText'
import type { PanelPart } from './parts/panelPart'

const parts: PanelPart[] = [
  { kind: 'paragraph', lead: true, text: 'Three **strong** picks [s2].' },
  { kind: 'heading', text: 'Prices' },
  { kind: 'table', columns: ['Model', 'Price'], rows: [['Aero | 14', '£1,149']] },
  {
    kind: 'chart',
    chart: 'bar',
    title: 'Battery',
    labels: ['Aero', 'Volt'],
    series: [{ name: 'Hours', values: [17, 14] }],
    unit: 'h',
  },
  { kind: 'callout', tone: 'warning', text: 'US keyboard.' },
  { kind: 'suggestions', items: ['More'] },
]

describe('partsToMarkdown', () => {
  it('writes every part as markdown, tables and charts as real tables', () => {
    const markdown = partsToMarkdown(parts)
    expect(markdown).toContain('## Prices')
    expect(markdown).toContain('| Aero \\| 14 | £1,149 |')
    expect(markdown).toContain('| Aero | 17 |')
    expect(markdown).toContain('> **Heads up:** US keyboard.')
    expect(markdown).not.toContain('More')
  })

  it('turns source markers into links', () => {
    const citations = {
      s2: { id: 's2', title: 'Guide', url: 'https://help.test/guide', site: 'Help' },
    }
    expect(partsToMarkdown(parts, citations)).toContain(
      'Three **strong** picks ([Help](https://help.test/guide)).',
    )
  })
})

describe('partsToSpeech', () => {
  it('keeps only the words worth hearing, without markdown', () => {
    expect(partsToSpeech(parts)).toBe('Three strong picks. Prices Heads up: US keyboard.')
  })
})

describe('panelMarkdown', () => {
  it('lists the pages searched on the web at the end', () => {
    const web = [{ id: 's9', title: 'Grants in Scotland', url: 'https://g.scot', site: 'g.scot' }]
    expect(panelMarkdown(parts, {}, web)).toMatch(
      /\*\*Searched the web\*\*\n- \[Grants in Scotland\]\(https:\/\/g\.scot\)$/,
    )
  })
})
