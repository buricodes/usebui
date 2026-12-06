import { describe, expect, it } from 'vitest'

import { sectionIconPath } from './sectionIcon'

describe('sectionIconPath', () => {
  it('picks an icon from the words in a section title', () => {
    expect(sectionIconPath('Reviews')).toContain('l2.6 5.6')
    expect(sectionIconPath('Who suits which')).toContain('M9 11')
    expect(sectionIconPath('Something else')).toBe('M4 6h16M4 12h16M4 18h10')
  })
})
