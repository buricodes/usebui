import { describe, expect, it } from 'vitest'

import { windowToGiveBack } from './helperFocus'

const change = { focused: 9, isHelper: true, userWindow: 1, sinceBuiMovedMs: 300 }

describe('windowToGiveBack', () => {
  it('gives focus back when a helper window jumps forward right after Bui moved it', () => {
    expect(windowToGiveBack(change)).toBe(1)
  })

  it('leaves it alone when the user opened the helper window later', () => {
    expect(windowToGiveBack({ ...change, sinceBuiMovedMs: 5000 })).toBeUndefined()
  })

  it('never touches focus on the user’s own windows', () => {
    expect(windowToGiveBack({ ...change, isHelper: false })).toBeUndefined()
  })

  it('does nothing when there is no window to go back to', () => {
    expect(windowToGiveBack({ ...change, userWindow: undefined })).toBeUndefined()
  })
})
