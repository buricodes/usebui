import { describe, expect, it } from 'vitest'

import type { ActEnd, BrowserContext } from '@/types/api/models.generated'

import {
  MAX_ROUNDS,
  buildActRequest,
  describePageChange,
  nextGoal,
  nextMove,
  withSteer,
} from './rounds'

const end = (fields: Partial<ActEnd>): ActEnd => ({
  next: false,
  steps: 1,
  firstTokenMs: 0,
  totalMs: 0,
  ...fields,
})
const context = { url: 'https://a.test/', title: 'A' } as BrowserContext

describe('nextMove', () => {
  it('goes on when the brain asks for the next round', () => {
    expect(nextMove({ end: end({ next: true }), terminal: null, failed: false }, 0)).toBe(
      'continue',
    )
    const next = { index: 3, kind: 'next' as const }
    expect(nextMove({ end: null, terminal: next, failed: false }, 2)).toBe('continue')
  })

  it('stops on done, failure, no next, and hands off when asked', () => {
    const done = { index: 1, kind: 'done' as const }
    const handoff = { index: 1, kind: 'handoff' as const }
    expect(nextMove({ end: end({ next: true }), terminal: done, failed: false }, 0)).toBe('finish')
    expect(nextMove({ end: end({ next: true }), terminal: null, failed: true }, 0)).toBe('finish')
    expect(nextMove({ end: end({}), terminal: null, failed: false }, 0)).toBe('finish')
    expect(nextMove({ end: null, terminal: handoff, failed: false }, 0)).toBe('handoff')
  })

  it('caps the number of rounds', () => {
    const outcome = { end: end({ next: true }), terminal: null, failed: false }
    expect(nextMove(outcome, MAX_ROUNDS - 1)).toBe('capped')
  })
})

describe('nextGoal', () => {
  it('prefers the goal the brain wrote, then the one so far', () => {
    expect(nextGoal('send it', end({ goal: 'send the mail' }), null)).toBe('send the mail')
    expect(nextGoal('send it', end({}), null)).toBe('send it')
  })
})

describe('withSteer', () => {
  it('keeps what the user said mid task under the goal', () => {
    expect(withSteer('open my profile', 'then the 1fps repo')).toBe(
      'open my profile\nThen the user said: then the 1fps repo',
    )
  })

  it('ignores empty words and sound tags', () => {
    expect(withSteer('open my profile', '[laughs]')).toBe('open my profile')
    expect(withSteer('open my profile', undefined)).toBe('open my profile')
  })

  it('stays under the server goal limit with long words', () => {
    const goal = ['x'.repeat(900), 'y'.repeat(900), 'z'.repeat(900), 'w'.repeat(900)].reduce(
      withSteer,
      'q'.repeat(3000),
    )
    expect(goal.length).toBeLessThan(2000)
    expect(goal.split('\n')).toHaveLength(4)
  })

  it('keeps the first request and only the latest few additions', () => {
    const goal = ['a', 'b', 'c', 'd', 'e'].reduce(withSteer, 'start')
    expect(goal.split('\n')).toEqual([
      'start',
      'Then the user said: c',
      'Then the user said: d',
      'Then the user said: e',
    ])
  })
})

describe('buildActRequest', () => {
  const base = { sessionId: 's', transcript: 'send a mail', context, done: ['a'], goal: '' }

  it('sends the words and recent turns on the first round only', () => {
    const turns = [{ user: 'hi', bui: 'hello', page: 'A' }]
    const first = buildActRequest({ ...base, round: 0, recentTurns: turns })
    expect(first).toMatchObject({ round: 0, transcript: 'send a mail', recentTurns: turns })
    expect(first.done).toBeUndefined()

    const later = buildActRequest({ ...base, round: 2, recentTurns: turns, lastResult: 'x' })
    expect(later).toMatchObject({ round: 2, goal: 'send a mail', done: ['a'], lastResult: 'x' })
    expect(later.transcript).toBeUndefined()
    expect(later.recentTurns).toBeUndefined()
  })

  it('sends the screenshot size so the brain can give pixel positions', () => {
    const request = buildActRequest({ ...base, round: 0, shot: { width: 1280, height: 800 } })
    expect(request).toMatchObject({ shotWidth: 1280, shotHeight: 800 })
  })

  it('sends what happened while the user spoke on the first round only', () => {
    const activity = { pageChanges: [{ atMs: 900, line: 'appeared: alert "Saved"' }] }
    expect(buildActRequest({ ...base, round: 0, activity }).activity).toEqual(activity)
    expect(buildActRequest({ ...base, round: 1, activity }).activity).toBeUndefined()
  })
})

describe('describePageChange', () => {
  it('names a new page, then what changed', () => {
    expect(describePageChange('https://b.test/', context, ['added: dialog'])).toBe(
      'now on "A" (https://a.test/); added: dialog',
    )
    expect(describePageChange('https://a.test/', context, [])).toBe('no visible change')
  })
})
