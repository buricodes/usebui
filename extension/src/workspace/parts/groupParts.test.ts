import { describe, expect, it } from 'vitest'

import { groupParts, groupStarts } from './groupParts'
import type { PanelPart } from './panelPart'

const metric = (label: string): PanelPart => ({ kind: 'metric', label, value: '1' })
const paragraph: PanelPart = { kind: 'paragraph', text: 'Hi' }

describe('groupParts', () => {
  it('puts neighbouring metrics in one row and keeps the rest single', () => {
    const groups = groupParts([paragraph, metric('A'), metric('B'), paragraph, metric('C')])
    expect(groups.map((group) => (group.kind === 'row' ? group.parts.length : 'single'))).toEqual([
      'single',
      2,
      'single',
      1,
    ])
  })
})

describe('groupStarts', () => {
  it("gives the index of each group's first part", () => {
    const metric = { kind: 'metric' as const, label: 'a', value: '1' }
    const heading = { kind: 'heading' as const, text: 'h' }
    expect(groupStarts(groupParts([heading, metric, metric, heading]))).toEqual([0, 1, 3])
  })
})

describe('pairs text with a chart', () => {
  const chart: PanelPart = {
    kind: 'chart',
    chart: 'bar',
    title: 'Price',
    labels: ['a'],
    series: [],
  }
  const heading: PanelPart = { kind: 'heading', text: 'h' }

  it('puts the text before a chart beside it and keeps indexes in order', () => {
    const groups = groupParts([heading, paragraph, paragraph, chart, paragraph])
    expect(groups.map((group) => group.kind)).toEqual(['single', 'pair', 'single'])
    expect(groupStarts(groups)).toEqual([0, 1, 4])
  })

  it('leaves a chart alone when no text comes before it', () => {
    expect(groupParts([heading, chart]).map((group) => group.kind)).toEqual(['single', 'single'])
  })
})
