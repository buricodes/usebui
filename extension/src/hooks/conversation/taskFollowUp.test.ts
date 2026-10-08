import { describe, expect, it } from 'vitest'

import type { JevLoopOutcome } from '@/execution/jevTypes'

import { followUpFor } from './taskFollowUp'

function outcome(fields: Partial<JevLoopOutcome>): JevLoopOutcome {
  return {
    ending: 'done',
    goal: 'open the report',
    steps: [
      {
        action: { type: 'click', target: '#1' },
        targetLabel: 'button "Search"',
        verification: {},
        events: [],
        changes: ['changed: results'],
        tripwires: [],
      },
    ],
    stepsBeforeResume: 0,
    finalDecision: null,
    totalMs: 0,
    ...fields,
  } as JevLoopOutcome
}

describe('followUpFor', () => {
  it('keeps the quick line for a real success', () => {
    expect(followUpFor({}, outcome({}))).toBeUndefined()
  })

  it('counts steps taken before a page load as acting', () => {
    expect(followUpFor({}, outcome({ steps: [], stepsBeforeResume: 1 }))).toBeUndefined()
  })

  it('asks the AI to speak any other ending, saying how it ended', () => {
    const consent = outcome({
      ending: 'needs-consent',
      detail: { label: 'Invite', verb: 'invite' },
    })
    expect(followUpFor({}, consent)).toEqual({
      question: expect.stringContaining('button "Invite", a final invite step'),
      kind: 'ending',
    })
    expect(followUpFor({}, outcome({ steps: [] }))?.kind).toBe('ending')
    expect(followUpFor({}, outcome({ ending: 'partly-done' }))?.kind).toBeUndefined()
  })

  it('tells the ending line the last step and the look-alike choices', () => {
    const tied = outcome({
      ending: 'ambiguous',
      detail: { options: ['checkbox "Sun 15"', 'checkbox "Mon 16"'] },
    })
    const question = followUpFor({}, tied)?.question ?? ''
    expect(question).toContain('Last step: clicked')
    expect(question).toContain('checkbox "Sun 15" or checkbox "Mon 16"')
  })

  it('answers the question the user asked instead', () => {
    expect(followUpFor({ answerAfter: 'say the total' }, outcome({}))).toEqual({
      question: 'say the total',
    })
  })

  it('never chains a follow-up, and stays quiet when interrupted', () => {
    expect(followUpFor({ fromFollowUp: true }, outcome({ ending: 'stuck' }))).toBeUndefined()
    expect(followUpFor({}, outcome({ ending: 'aborted' }))).toBeUndefined()
  })
})
