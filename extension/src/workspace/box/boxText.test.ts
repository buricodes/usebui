import { describe, expect, it } from 'vitest'

import { dayLabel, greetingFor, homeLine } from './boxText'

describe('greetingFor', () => {
  it('greets by the time of day', () => {
    expect(greetingFor(3)).toBe('Hey, night owl')
    expect(greetingFor(9)).toBe('Good morning')
    expect(greetingFor(14)).toBe('Good afternoon')
    expect(greetingFor(19)).toBe('Good evening')
    expect(greetingFor(23)).toBe('Hey, night owl')
  })
})

describe('homeLine', () => {
  it('sums up what is going on in one line', () => {
    expect(homeLine(1, 2)).toBe('1 errand on the go, 2 things in your library.')
    expect(homeLine(0, 1)).toBe('1 thing in your library.')
    expect(homeLine(0, 0)).toBe('Nothing on the go. Just talk when you need me.')
  })
})

describe('dayLabel', () => {
  it('calls the current day Today and names other days', () => {
    const now = new Date(2026, 10, 24, 15).getTime()
    expect(dayLabel(new Date(2026, 10, 24, 9).getTime(), now)).toBe('Today')
    expect(dayLabel(new Date(2026, 10, 23, 9).getTime(), now)).toBe('Monday 23 November')
  })
})
