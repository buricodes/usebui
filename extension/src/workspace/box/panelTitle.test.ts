import { describe, expect, it } from 'vitest'

import { panelTitle, shortGoal } from './panelTitle'

describe('panelTitle', () => {
  it('uses the first heading or table title Bui wrote', () => {
    expect(panelTitle([{ kind: 'heading', text: 'Desks compared' }], 'anything')).toBe(
      'Desks compared',
    )
  })

  it('turns an internal brief into a short name', () => {
    const goal =
      'Lay out the key features of dusk bot described on this page as a table for the user to read or keep: per-bot computer'
    expect(panelTitle([], goal)).toBe('Key features of dusk bot described on this page')
  })
})

describe('shortGoal', () => {
  it('cuts a helper brief down to its first clause', () => {
    const brief =
      "Compare the first two monitor light bars from the user's Amazon.in search results for 'monitor light bar': 1) Quntis"
    expect(shortGoal(brief)).toBe('Compare the first two monitor light bars')
  })
})
