import { describe, expect, it } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import {
  mayChangePage,
  needsRealInput,
  placeOf,
  scrollAmount,
  waitMs,
  webAddress,
} from './stepPlan'

const step = (fields: Partial<ActStep>): ActStep => ({ index: 0, kind: 'scroll', ...fields })

describe('placeOf', () => {
  it('sends each kind where it runs', () => {
    expect(placeOf('say')).toBe('voice')
    expect(placeOf('click')).toBe('page')
    expect(placeOf('open')).toBe('tab')
    expect(placeOf('wait')).toBe('clock')
    expect(placeOf('handoff')).toBe('stop')
  })

  it('knows which steps may change the page', () => {
    expect(mayChangePage('click')).toBe(true)
    expect(mayChangePage('newtab')).toBe(true)
    expect(mayChangePage('point')).toBe(false)
  })
})

describe('needsRealInput', () => {
  it('asks for the debugger only for clicks and typing', () => {
    for (const kind of ['click', 'fill', 'press', 'type', 'drag', 'hover'] as const) {
      expect(needsRealInput(kind)).toBe(true)
    }
    for (const kind of ['say', 'point', 'scroll', 'open', 'target', 'newtab', 'done'] as const) {
      expect(needsRealInput(kind)).toBe(false)
    }
  })
})

describe('waitMs', () => {
  it('waits the given seconds, capped at five', () => {
    expect(waitMs(step({ kind: 'wait', value: '2' }))).toBe(2000)
    expect(waitMs(step({ kind: 'wait', value: '30' }))).toBe(5000)
    expect(waitMs(step({ kind: 'wait', value: 'soon' }))).toBe(0)
  })
})

describe('scrollAmount', () => {
  it('scrolls most of a screen in the asked direction', () => {
    expect(scrollAmount(step({ text: 'down' }), 1000)).toBe(800)
    expect(scrollAmount(step({ text: 'up' }), 1000)).toBe(-800)
    expect(scrollAmount(step({ dy: -1 }), 1000)).toBe(-800)
  })

  it('uses a pixel amount when one is given', () => {
    expect(scrollAmount(step({ dy: 300 }), 1000)).toBe(300)
  })
})

describe('webAddress', () => {
  it('keeps web addresses and adds a missing scheme', () => {
    expect(webAddress('https://example.com/a')).toBe('https://example.com/a')
    expect(webAddress('example.com')).toBe('https://example.com/')
  })

  it('refuses anything that is not a web page', () => {
    expect(webAddress('javascript:alert(1)')).toBeNull()
    expect(webAddress(undefined)).toBeNull()
  })
})
