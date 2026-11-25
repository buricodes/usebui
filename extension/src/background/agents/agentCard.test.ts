import { describe, expect, it } from 'vitest'

import {
  agentCardPatch,
  firstLine,
  isFinishedStatus,
  linkedPages,
  newAgentCard,
  samePage,
} from './agentCard'

describe('agentCardPatch', () => {
  it('shows the plan step that is in progress', () => {
    const plan = [
      { step: 'Search', status: 'completed' as const },
      { step: 'Compare prices', status: 'in_progress' as const },
    ]
    expect(agentCardPatch({ seq: 1, kind: 'plan', plan }, 5)).toEqual({
      plan,
      step: 'Compare prices',
      activity: 'acting',
    })
  })

  it('waits on a question and clears it when the job runs again', () => {
    const question = { text: 'What budget?', choices: ['Under £300'] }
    expect(agentCardPatch({ seq: 2, kind: 'question', question }, 5)).toMatchObject({
      question,
      activity: 'waiting',
    })
    expect(agentCardPatch({ seq: 3, kind: 'status', status: 'running' }, 5)).toEqual({
      activity: 'acting',
      question: undefined,
    })
  })

  it('keeps the report and ends the card when the job is done', () => {
    const answer = agentCardPatch({ seq: 4, kind: 'answer', text: 'The E7 wins.\n\n| a |' }, 5)
    expect(answer).toEqual({ summary: 'The E7 wins.\n\n| a |', step: 'The E7 wins.' })
    const done = { seq: 5, kind: 'status' as const, status: 'done' as const }
    expect(agentCardPatch(done, 9)).toMatchObject({ activity: 'done', endedAt: 9 })
    expect(isFinishedStatus(done)).toBe(true)
  })

  it('starts as a thinking background card', () => {
    expect(newAgentCard('a1', 'Desks', 3)).toMatchObject({
      background: true,
      goal: 'Desks',
    })
    expect(firstLine('  One.\nTwo')).toBe('One.')
  })
})

describe('pictures from cited pages', () => {
  it('matches a short product link to the long address the helper visited', () => {
    const visited = 'https://www.amazon.in/Overlord-Albedo-Figure/dp/B0F47ZK2PP/ref=sr_1_1?k=x'
    expect(samePage('https://amazon.in/dp/B0F47ZK2PP', visited)).toBe(true)
    expect(samePage('https://amazon.in/dp/B0F47ZK2PP', 'https://www.amazon.in/s?k=albedo')).toBe(
      false,
    )
    expect(samePage('https://shop.test/a', 'https://other.test/a')).toBe(false)
    expect(samePage('https://shop.test/s', 'https://shop.test/shop/item')).toBe(false)
  })

  it('reads the links a report cites', () => {
    expect(linkedPages('Pick [A](https://a.test/p) and [B](https://b.test/q).')).toEqual([
      'https://a.test/p',
      'https://b.test/q',
    ])
  })
})
