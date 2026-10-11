import { describe, expect, it } from 'vitest'

import type { DecideResult } from '@/services/decide'

import {
  blockedEnding,
  doneEnding,
  goalScoreOf,
  isRepeat,
  settleUnsureDone,
  targetEnding,
} from './jevRules'
import type { JevStepRecord } from './jevTypes'

function decision(fields: Partial<DecideResult>): DecideResult {
  return {
    action: 'click',
    target: '#1',
    isActionable: 1,
    goalProbability: 0,
    ...fields,
  } as DecideResult
}

function step(fields: Partial<JevStepRecord>): JevStepRecord {
  return {
    action: { type: 'click', target: '#1' },
    verification: {},
    changes: ['changed: something'],
    tripwires: [],
    ...fields,
  } as JevStepRecord
}

describe('blockedEnding', () => {
  it('stops on a confident login, captcha, permission or validation blocker', () => {
    expect(blockedEnding(decision({ blocker: 'login', blockerConfidence: 0.9 }))).toEqual({
      ending: 'blocked',
      detail: { blocker: 'login' },
    })
  })

  it('ignores an unsure blocker', () => {
    expect(blockedEnding(decision({ blocker: 'captcha', blockerConfidence: 0.3 }))).toBeNull()
  })

  it('stops when the request is not actionable on this page', () => {
    expect(blockedEnding(decision({ isActionable: 0.2 }))).toEqual({ ending: 'not-actionable' })
  })

  it('goes ahead when Jev doubts the page but has a clear first step', () => {
    const clear = decision({ isActionable: 0.48, confidence: 0.82, targetConfidence: 0.8 })
    expect(blockedEnding(clear)).toBeNull()
    const unclear = decision({ isActionable: 0.48, confidence: 0.4, targetConfidence: 0.8 })
    expect(blockedEnding(unclear)).toEqual({ ending: 'not-actionable' })
  })

  it('lets Jev finish on a page with nothing left to do', () => {
    expect(blockedEnding(decision({ action: 'done', isActionable: 0.46 }))).toBeNull()
  })
})

describe('targetEnding', () => {
  it('ends when Jev says there is no target', () => {
    expect(targetEnding(decision({ target: 'none' }))).toEqual({ ending: 'no-target' })
  })

  it('asks the user when two similar items are nearly tied', () => {
    const tied = decision({
      targetRanking: [
        { id: '#1', label: 'row "Invoice March"', probability: 0.3 },
        { id: '#2', label: 'row "Invoice March copy"', probability: 0.28 },
      ],
    })
    expect(targetEnding(tied)).toEqual({
      ending: 'ambiguous',
      detail: { options: ['row "Invoice March"', 'row "Invoice March copy"'] },
    })
  })

  it('goes ahead when one target clearly wins', () => {
    const clear = decision({
      targetRanking: [
        { id: '#1', label: 'row "Invoice March"', probability: 0.8 },
        { id: '#2', label: 'row "Invoice March copy"', probability: 0.1 },
      ],
    })
    expect(targetEnding(clear)).toBeNull()
  })
})

describe('doneEnding', () => {
  it('trusts goalDone over goalProbability when Jev sends both', () => {
    expect(goalScoreOf(decision({ goalDone: 0.2, goalProbability: 0.95 }))).toBe(0.2)
  })

  it('reports done only when the last step was confirmed', () => {
    const done = decision({ action: 'done', goalDone: 0.95 })
    expect(doneEnding(done, [], [step({})])).toEqual({ ending: 'done' })
    expect(doneEnding(done, [], [step({ changes: [], tripwires: [] })])).toEqual({
      ending: 'unverified',
    })
  })

  it('counts a done as finished when Jev is sure the goal is reached', () => {
    const done = decision({ action: 'done', goalDone: 0.58, goalProbability: 0.94 })
    expect(doneEnding(done, [], [step({})])).toEqual({ ending: 'done' })
  })

  it('calls a done partly done when Jev doubts the goal', () => {
    const doubtful = decision({ action: 'done', goalDone: 0.4, goalProbability: 0.36 })
    expect(doneEnding(doubtful, [], [step({})])).toEqual({ ending: 'partly-done' })
  })

  it('does not end while Jev still wants a step', () => {
    expect(doneEnding(decision({ goalDone: 0.1 }), [], [step({})])).toBeNull()
  })
})

describe('settleUnsureDone', () => {
  const scores = (done: number, click: number) => ({ done, click, back: 0.04 })

  it('takes the runner up when done only just wins and the goal looks unfinished', () => {
    const unsure = decision({
      action: 'done',
      goalDone: 0.24,
      actionProbabilities: scores(0.47, 0.44),
    })
    expect(settleUnsureDone(unsure).action).toBe('click')
  })

  it('keeps a clear done', () => {
    const clear = decision({
      action: 'done',
      goalDone: 0.24,
      actionProbabilities: scores(0.86, 0.07),
    })
    expect(settleUnsureDone(clear).action).toBe('done')
  })

  it('keeps a close done when the goal already looks finished', () => {
    const finished = decision({
      action: 'done',
      goalDone: 0.7,
      actionProbabilities: scores(0.48, 0.47),
    })
    expect(settleUnsureDone(finished).action).toBe('done')
  })
})

describe('isRepeat', () => {
  const fill = (target: string, value: string) => ({ type: 'fill', target, value }) as const

  it('treats refilling the same field on an unchanged page as a repeat, whatever the value', () => {
    const prior = { action: fill('#152', 'first try'), fingerprint: 'page' }
    expect(isRepeat(fill('#152', 'second try'), 'page', prior)).toBe(true)
  })

  it('lets the next field of a form be filled', () => {
    const prior = { action: fill('#152', 'Bui Plus'), fingerprint: 'page' }
    expect(isRepeat(fill('#156', 'Twelve'), 'page', prior)).toBe(false)
  })

  it('lets a field be filled again once the page has changed', () => {
    const prior = { action: fill('#152', 'first try'), fingerprint: 'before' }
    expect(isRepeat(fill('#152', 'second try'), 'after', prior)).toBe(false)
  })
})
