import { describe, expect, it } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import {
  endedUnchanged,
  isActionLine,
  noteLine,
  observedChange,
  outcomeLine,
  stepWorked,
  trimDoneLog,
} from './doneLog'

const step = (fields: Partial<ActStep>): ActStep => ({ index: 0, kind: 'click', ...fields })

describe('outcomeLine', () => {
  it('names the step, its ref and label, then the outcome', () => {
    expect(outcomeLine(step({ ref: '#12', text: 'Compose' }), 'ok, dialog opened')).toBe(
      'click #12 "Compose": ok, dialog opened',
    )
    expect(outcomeLine(step({ kind: 'fill', ref: '7', value: 'secret' }), 'value set')).toBe(
      'fill #7: value set',
    )
    expect(outcomeLine(step({ ref: '#40' }), 'ref not found')).toBe('click #40: ref not found')
  })

  it('describes keys, scrolling and speech plainly', () => {
    expect(outcomeLine(step({ kind: 'press', key: 'Enter', ref: '#3' }), 'ok')).toBe(
      'press Enter on #3: ok',
    )
    expect(outcomeLine(step({ kind: 'scroll', text: 'down' }), 'ok')).toBe('scroll down: ok')
    expect(outcomeLine(step({ kind: 'say', text: 'On it' }), '')).toBe('said "On it"')
  })

  it('keeps the question at the end of a long spoken line', () => {
    const text =
      'So the gist is that cookieless gets you behaviour data, but it comes with trade-offs. Want me to dig into the bottom part?'
    expect(outcomeLine(step({ kind: 'say', text }), '')).toMatch(
      /Want me to dig into the bottom part\?"$/,
    )
  })
})

describe('trimDoneLog', () => {
  it('keeps the latest forty lines', () => {
    const lines = Array.from({ length: 45 }, (_, index) => `line ${index}`)
    const kept = trimDoneLog(lines)
    expect(kept).toHaveLength(40)
    expect(kept[0]).toBe('line 5')
  })
})

describe('observedChange', () => {
  it('reports up to two changes, or none', () => {
    expect(observedChange([])).toBe('ok, no visible change')
    expect(observedChange(['a', 'b', 'c'])).toBe('ok, a; b')
  })
})

describe('noteLine', () => {
  it('keeps what the round found so later rounds remember it', () => {
    const note = 'mStand 4.8 stars, 6893 ratings, 4566 rupees'
    expect(noteLine(step({ kind: 'next', text: note }))).toBe(`noted: "${note}"`)
  })

  it('stays within the length the server accepts for one line', () => {
    expect(noteLine(step({ kind: 'next', text: 'x'.repeat(900) }))?.length).toBeLessThanOrEqual(400)
  })

  it('keeps nothing for an empty note', () => {
    expect(noteLine(step({ kind: 'next', text: '  ' }))).toBeNull()
  })
})

describe('isActionLine', () => {
  it('keeps what Bui did and drops what it said or noted', () => {
    expect(isActionLine('type "hello": typed')).toBe(true)
    expect(isActionLine('double click #4: ok')).toBe(true)
    expect(isActionLine('newtab https://example.com: ok, opened in a new tab')).toBe(true)
    expect(isActionLine('said "On it"')).toBe(false)
    expect(isActionLine('noted: "prices seen"')).toBe(false)
    expect(isActionLine('next "check results"')).toBe(false)
  })
})

describe('endedUnchanged', () => {
  it('looks at the last action, not notes or speech after it', () => {
    const clicked = 'click #17 "Settings": ok, no visible change'
    expect(endedUnchanged([clicked, 'said "Opening settings"', 'next look for categories'])).toBe(
      true,
    )
    expect(endedUnchanged([clicked, 'click #20 "Defaults": ok, URL changed'])).toBe(false)
    expect(endedUnchanged([])).toBe(false)
  })
})

describe('draw lines', () => {
  it('name the mark, where it went and its note, and do not count as actions', () => {
    const drew = outcomeLine(
      step({ kind: 'draw', text: 'circle', ref: '#9', value: 'free on Mac' }),
      'ok, drew a circle',
    )
    expect(drew).toBe('draw circle #9 "free on Mac": ok, drew a circle')
    expect(isActionLine(drew)).toBe(false)
    expect(endedUnchanged(['click #4: ok, no visible change', drew])).toBe(true)
  })
})

describe('stepWorked', () => {
  it.each(['ok', 'ok, scrolled down', 'value set', 'typed', 'Found: Saved'])(
    '%s worked',
    (outcome) => {
      expect(stepWorked(outcome)).toBe(true)
    },
  )

  it.each([
    'ref not found',
    'value did not stick',
    'refused: secret field',
    'unknown key',
    'could not scroll down any further',
    'page did not answer',
    'fill needs its ref, key or text',
  ])('%s failed', (outcome) => {
    expect(stepWorked(outcome)).toBe(false)
  })
})
