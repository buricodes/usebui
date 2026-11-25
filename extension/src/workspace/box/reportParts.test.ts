import { describe, expect, it } from 'vitest'

import { reportParts } from './reportParts'

describe('reportParts', () => {
  it('turns a markdown table in a report into a table between paragraphs', () => {
    const report = [
      'Quntis light bars compared',
      '',
      '| | Focus 41 cm | Glow 51 cm |',
      '|---|---|---|',
      '| Price | ₹3,799 | ₹5,699 |',
      '| Rating | 4.4 | 4.2 |',
      '',
      'Pick the Glow for curved screens.',
    ].join('\n')
    const parts = reportParts(report)
    expect(parts.map((part) => part.kind)).toEqual(['heading', 'table', 'paragraph'])
    const table = parts[1]
    if (table?.kind !== 'table') throw new Error('no table')
    expect(table.columns).toEqual([' ', 'Focus 41 cm', 'Glow 51 cm'])
    expect(table.rows).toEqual([
      ['Price', '₹3,799', '₹5,699'],
      ['Rating', '4.4', '4.2'],
    ])
  })

  it('keeps plain text as one paragraph and headings as headings', () => {
    expect(reportParts('## Verdict\nGo for the E7.').map((part) => part.kind)).toEqual([
      'heading',
      'paragraph',
    ])
  })
})

describe('report sections', () => {
  it('finds section titles, the verdict and links', () => {
    const report = [
      'Reviews',
      'Focus: praise for value.',
      '',
      'Recommendation: take the Focus at ₹3,799.',
      '',
      'Links',
      'Focus: https://www.amazon.in/dp/B0DZHLGQ9D',
      'Glow: https://www.amazon.in/dp/B0H3P5CQTR',
    ].join('\n')
    const parts = reportParts(report)
    expect(parts.map((part) => part.kind)).toEqual([
      'heading',
      'paragraph',
      'callout',
      'heading',
      'items',
    ])
    const links = parts[4]
    if (links?.kind !== 'items') throw new Error('no links')
    expect(links.items.map((item) => item.title)).toEqual(['Focus', 'Glow'])
  })
})

describe('short facts', () => {
  it('keeps a short label and value as text, not a heading', () => {
    const parts = reportParts('Price: ₹3,799\nRating: 4.4 stars')
    expect(parts.map((part) => part.kind)).toEqual(['paragraph'])
  })

  it('drops bold marks around a heading', () => {
    const parts = reportParts('**Side by side**\n| a | b |\n|---|---|\n| 1 | 2 |')
    expect(parts[0]).toEqual({ kind: 'heading', text: 'Side by side' })
    expect(reportParts('## **Reviews**\ntext')[0]).toEqual({ kind: 'heading', text: 'Reviews' })
  })
})
