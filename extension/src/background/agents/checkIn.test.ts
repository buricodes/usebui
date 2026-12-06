import { describe, expect, it } from 'vitest'

import {
  CHECK_IN_EVERY_MS,
  FIRST_CHECK_IN_MS,
  MAX_CHECK_INS,
  checkInDue,
  checkInLine,
  newCheckIn,
  noteToldCheckIn,
  noteWaiting,
} from './checkIn'

const START = 1_000_000

describe('checkInDue', () => {
  it('waits for the first check in, then spaces them out', () => {
    const checkIn = newCheckIn('Grid storage report', START)
    expect(checkInDue(checkIn, START + FIRST_CHECK_IN_MS - 1)).toBe(false)
    expect(checkInDue(checkIn, START + FIRST_CHECK_IN_MS)).toBe(true)
    noteToldCheckIn(checkIn, START + FIRST_CHECK_IN_MS)
    expect(checkInDue(checkIn, START + FIRST_CHECK_IN_MS + 1)).toBe(false)
    expect(checkInDue(checkIn, START + FIRST_CHECK_IN_MS + CHECK_IN_EVERY_MS)).toBe(true)
  })

  it('does not burst after a long wait on the user', () => {
    const checkIn = newCheckIn('Grid storage report', START)
    noteWaiting(checkIn, true, START + 10_000)
    const answered = START + 20 * 60_000
    noteWaiting(checkIn, false, answered)
    expect(checkInDue(checkIn, answered + 1)).toBe(false)
    expect(checkInDue(checkIn, answered + FIRST_CHECK_IN_MS)).toBe(true)
  })

  it('counts from when Bui started watching again, not from when the helper began', () => {
    const resumed = START + 5 * 60_000
    const checkIn = newCheckIn('Grid storage report', START, resumed)
    expect(checkInDue(checkIn, resumed + 15_000)).toBe(false)
    expect(checkInDue(checkIn, resumed + FIRST_CHECK_IN_MS)).toBe(true)
  })

  it('stays quiet while the helper waits on the user, and after the last check in', () => {
    const later = START + 60 * 60_000
    expect(checkInDue({ ...newCheckIn('x', START), waiting: true }, later)).toBe(false)
    expect(checkInDue({ ...newCheckIn('x', START), told: MAX_CHECK_INS }, later)).toBe(false)
  })
})

describe('checkInLine', () => {
  it('says what the helper is doing and how long is left from its plan', () => {
    const checkIn = {
      ...newCheckIn('Grid storage report', START),
      plan: [
        { step: 'Outline the questions', status: 'completed' as const },
        { step: 'Read the sources', status: 'in_progress' as const },
        { step: 'Write the report', status: 'pending' as const },
      ],
    }
    const line = checkInLine(checkIn, START + 2 * 60_000)
    expect(line).toContain('Grid storage report')
    expect(line).toContain('Right now: read the sources.')
    expect(line).toContain('About 4 more minutes.')
  })

  it('says it needs a little longer when nothing is done yet', () => {
    const line = checkInLine(newCheckIn('Desks', START), START + FIRST_CHECK_IN_MS)
    expect(line).toMatch(/little longer|Bit more time/)
    expect(line).not.toContain('Right now')
  })
})
