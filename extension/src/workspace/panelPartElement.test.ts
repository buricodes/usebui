import { describe, expect, it } from 'vitest'

import { isPanelUiTarget, panelPartIndex } from './panelPartElement'

describe('panelPartIndex', () => {
  it('reads the part number from a panel part ref', () => {
    expect(panelPartIndex('P2.7')).toBe(6)
    expect(panelPartIndex(' P10.1 ')).toBe(0)
  })

  it('ignores panel refs and page refs', () => {
    expect(panelPartIndex('P2')).toBeNull()
    expect(panelPartIndex('#12')).toBeNull()
  })
})

describe('isPanelUiTarget', () => {
  it('knows panel parts and sidebar rows, not page refs', () => {
    expect(isPanelUiTarget('P2.3')).toBe(true)
    expect(isPanelUiTarget('panel:4f2a-91')).toBe(true)
    expect(isPanelUiTarget('section:made-for-you')).toBe(true)
    expect(isPanelUiTarget('#12')).toBe(false)
    expect(isPanelUiTarget('panel:"x"]')).toBe(false)
  })
})
