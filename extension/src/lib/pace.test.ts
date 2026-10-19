import { describe, expect, it } from 'vitest'

import { beginPace, isQuickPace } from './pace'

describe('pace', () => {
  it('is quick only while a quick task runs', () => {
    const end = beginPace(true)
    expect(isQuickPace()).toBe(true)
    end()
    expect(isQuickPace()).toBe(false)
  })

  it('lets an old task end without slowing the task that replaced it', () => {
    const endOld = beginPace(true)
    const endNew = beginPace(true)
    endOld()
    expect(isQuickPace()).toBe(true)
    endNew()
    expect(isQuickPace()).toBe(false)
  })

  it('a normal task replaces a quick one at normal pace', () => {
    const endQuick = beginPace(true)
    beginPace(false)
    expect(isQuickPace()).toBe(false)
    endQuick()
  })
})
