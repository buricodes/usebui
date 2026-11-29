import { describe, expect, it } from 'vitest'

import {
  DISPATCH_TAIL_MS,
  createDispatchWindows,
  hitsTarget,
  isUsersInput,
  ringBox,
} from './takeover'

describe('createDispatchWindows', () => {
  it("counts Bui's own steps and a short tail after them as Bui's input", () => {
    let now = 0
    const windows = createDispatchWindows(() => now)
    expect(windows.isBuiDispatching()).toBe(false)
    windows.begin()
    expect(windows.isBuiDispatching()).toBe(true)
    now = 1000
    windows.end()
    now += DISPATCH_TAIL_MS - 1
    expect(windows.isBuiDispatching()).toBe(true)
    now += 1
    expect(windows.isBuiDispatching()).toBe(false)
  })
})

describe('isUsersInput', () => {
  it("takes the user's real clicks and keys, not scrolling", () => {
    expect(isUsersInput({ type: 'pointerdown', isTrusted: true }, false)).toBe(true)
    expect(isUsersInput({ type: 'wheel', isTrusted: true }, false)).toBe(false)
    expect(isUsersInput({ type: 'keydown', isTrusted: true, key: 'a' }, false)).toBe(true)
  })

  it("ignores Bui's own input, made up events and Bui's shortcut keys", () => {
    expect(isUsersInput({ type: 'pointerdown', isTrusted: true }, true)).toBe(false)
    expect(isUsersInput({ type: 'pointerdown', isTrusted: false }, false)).toBe(false)
    expect(isUsersInput({ type: 'keydown', isTrusted: true, key: 'Control' }, false)).toBe(false)
    expect(isUsersInput({ type: 'keydown', isTrusted: true, key: 'Escape' }, false)).toBe(false)
    expect(isUsersInput({ type: 'mousemove', isTrusted: true }, false)).toBe(false)
  })
})

describe('target hit testing', () => {
  it('rings an element by its box, or a point by a small square', () => {
    expect(ringBox({ left: 10, top: 20, width: 100, height: 30 }, { x: 0, y: 0 })).toEqual({
      left: 10,
      top: 20,
      right: 110,
      bottom: 50,
    })
    expect(ringBox(null, { x: 100, y: 100 })).toEqual({
      left: 78,
      top: 78,
      right: 122,
      bottom: 122,
    })
  })

  it('counts a click near the edge as a hit', () => {
    const box = { left: 10, top: 20, right: 110, bottom: 50 }
    expect(hitsTarget(box, { x: 60, y: 35 })).toBe(true)
    expect(hitsTarget(box, { x: 120, y: 35 })).toBe(true)
    expect(hitsTarget(box, { x: 130, y: 35 })).toBe(false)
  })
})
