import { describe, expect, it } from 'vitest'

import { MAX_TABS, afterClose, canClose, canStartHelper, followTab, listTabs } from './tabTracking'

describe('tab trail', () => {
  it('follows a new tab and remembers where it came from', () => {
    const trail = followTab(followTab({ current: 1, previous: [] }, 2), 3)
    expect(trail).toEqual({ current: 3, previous: [1, 2] })
    expect(followTab(trail, 3)).toBe(trail)
    expect(followTab(trail, 1)).toEqual({ current: 1, previous: [2, 3] })
  })

  it('goes back to the previous tab when the task tab closes', () => {
    const trail = { current: 3, previous: [1, 2] }
    expect(afterClose(trail, 3, [1, 2])).toEqual({ current: 2, previous: [1] })
    expect(afterClose(trail, 2, [1, 3])).toEqual({ current: 3, previous: [1] })
    expect(afterClose({ current: 3, previous: [] }, 3, [])).toBeNull()
  })

  it('skips previous tabs that are already gone', () => {
    expect(afterClose({ current: 3, previous: [1, 2] }, 3, [1])).toEqual({
      current: 1,
      previous: [],
    })
  })

  it('never closes the last tab of a window', () => {
    expect(canClose(1)).toBe(false)
    expect(canClose(2)).toBe(true)
  })
})

describe('listTabs', () => {
  it('lists tabs with the active one flagged', () => {
    const tabs = [
      { id: 1, title: 'Mail', url: 'https://mail.test', active: true },
      { id: 2, title: 'Docs', url: 'https://docs.test' },
      { title: 'no id' },
    ]
    expect(listTabs(tabs, 1)).toEqual([
      { id: 1, title: 'Mail', url: 'https://mail.test', active: true },
      { id: 2, title: 'Docs', url: 'https://docs.test' },
    ])
  })

  it('keeps at most forty, always including the task tab', () => {
    const tabs = Array.from({ length: 50 }, (_, index) => ({ id: index + 1 }))
    const listed = listTabs(tabs, 50)
    expect(listed).toHaveLength(MAX_TABS)
    expect(listed.at(-1)?.id).toBe(50)
  })
})

describe('canStartHelper', () => {
  it('allows up to three helpers at once', () => {
    expect(canStartHelper(2)).toBe(true)
    expect(canStartHelper(3)).toBe(false)
  })
})
