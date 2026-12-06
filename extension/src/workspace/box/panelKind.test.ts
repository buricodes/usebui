import { describe, expect, it } from 'vitest'

import { panelKindOf } from './panelKind'

describe('panelKindOf', () => {
  it('names a panel by its first visual part', () => {
    expect(
      panelKindOf([
        { kind: 'paragraph', text: 'x' },
        { kind: 'table', columns: [], rows: [] },
      ]),
    ).toBe('table')
    expect(panelKindOf([{ kind: 'paragraph', text: 'x' }])).toBe('text')
  })
})
