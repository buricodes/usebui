import { describe, expect, it } from 'vitest'

import type { TaskCard } from '@/execution/fast/taskCards'

import { elapsedText, glanceState, needsAnswer, planPosition } from './glanceText'

const card = (fields: Partial<TaskCard>): TaskCard => ({
  taskId: 't',
  tabId: -1,
  goal: 'Light bars',
  step: 'reading reviews',
  rounds: 0,
  activity: 'acting',
  background: true,
  startedAt: 0,
  ...fields,
})

describe('glance text', () => {
  it('shows how long the helper has been going until it names a stage', () => {
    expect(glanceState(card({ step: '' }), 24_000)).toBe('0:24')
    expect(elapsedText(125_000)).toBe('2:05')
  })

  it('shows the stage and where it is in the plan', () => {
    const plan = [
      { step: 'Search', status: 'completed' as const },
      { step: 'Read reviews', status: 'in_progress' as const },
      { step: 'Write it up', status: 'pending' as const },
    ]
    expect(glanceState(card({ plan }), 0)).toBe('reading reviews · 2/3')
    expect(glanceState(card({ step: 'Opening\n  sheets.test' }), 0)).toBe('Opening sheets.test')
  })

  it('counts plan steps', () => {
    expect(planPosition(undefined)).toBe('')
    expect(planPosition([{ step: 'a', status: 'pending' }])).toBe('')
    expect(
      planPosition([
        { step: 'a', status: 'completed' },
        { step: 'b', status: 'completed' },
      ]),
    ).toBe('2/2')
  })

  it('asks for a yes when the question has choices, otherwise for the user', () => {
    const asking = card({
      activity: 'waiting',
      question: { text: 'Book it?', choices: ['Yes', 'No'] },
    })
    expect(glanceState(asking, 0)).toBe('needs a yes')
    expect(glanceState(card({ activity: 'waiting' }), 0)).toBe('needs you')
  })

  it('keeps only helpers waiting on the user as cards, not what the user said', () => {
    expect(needsAnswer(card({ activity: 'waiting' }))).toBe(true)
    expect(needsAnswer(card({ activity: 'acting' }))).toBe(false)
    expect(needsAnswer(card({ activity: 'waiting', background: false }))).toBe(false)
  })
})
