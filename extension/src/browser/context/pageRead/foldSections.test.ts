import { describe, expect, it } from 'vitest'

import { foldSections } from './foldSections'

describe('foldSections', () => {
  it('starts a new section at each heading', () => {
    const folded = foldSections(
      [
        { text: 'Intro line', heading: false },
        { text: 'Prices', heading: true },
        { text: 'Aero 14 is £1,149', heading: false },
        { text: 'Volt 13 is £899', heading: false },
      ],
      1000,
    )
    expect(folded).toEqual({
      sections: [
        { text: 'Intro line' },
        { heading: 'Prices', text: 'Aero 14 is £1,149\nVolt 13 is £899' },
      ],
      truncated: false,
    })
  })

  it('stops at the character budget and says so', () => {
    const folded = foldSections(
      [
        { text: 'aaaa', heading: false },
        { text: 'bbbb', heading: false },
      ],
      6,
    )
    expect(folded).toEqual({ sections: [{ text: 'aaaa' }], truncated: true })
  })
})
