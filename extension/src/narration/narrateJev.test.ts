import { describe, expect, it } from 'vitest'

import { narrateJevStep, spokenTarget } from './narrateJev'

describe('spokenTarget', () => {
  it('turns a page map label into words', () => {
    expect(spokenTarget('slider "Min."')).toBe('the Min. slider')
    expect(spokenTarget('checkbox "Very Good: 8+"')).toBe('the Very Good: 8+ checkbox')
  })

  it('keeps long names out of speech', () => {
    expect(spokenTarget(`button "${'x'.repeat(60)}"`)).toBe('that button')
    expect(spokenTarget(undefined)).toBe('that one')
  })
})

describe('narrateJevStep', () => {
  it('names what it could not reach', () => {
    const line = narrateJevStep({
      action: { type: 'slide', target: '#27', to: 120 },
      verification: { targetFound: false },
      events: [],
      targetLabel: 'slider "Min."',
    } as unknown as Parameters<typeof narrateJevStep>[0])
    expect(line?.speech?.toLowerCase()).toContain('min. slider')
  })
})
