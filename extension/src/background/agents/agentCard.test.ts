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

  it('names what the helper is doing in its browser', () => {
    const call = (op: 'open' | 'fill', args: Record<string, unknown>) => ({
      seq: 6,
      kind: 'browser' as const,
      call: { id: 'c1', op, args },
    })
    expect(agentCardPatch(call('open', { url: 'https://www.sheets.test/new' }), 5)).toEqual({
      step: 'Opening sheets.test',
    })
    expect(agentCardPatch(call('open', { tabId: 3 }), 5)).toEqual({ step: 'Opening a page' })
    expect(agentCardPatch(call('fill', { ref: '#4' }), 5)).toEqual({ step: 'Filling in a field' })
    expect(agentCardPatch({ seq: 7, kind: 'browser' }, 5)).toEqual({})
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
    const visited = 'https://www.shop.test/Desk-Lamp/dp/A000000001/ref=sr_1_1?k=x'
    expect(samePage('https://shop.test/dp/A000000001', visited)).toBe(true)
    expect(samePage('https://shop.test/dp/A000000001', 'https://www.shop.test/s?k=lamp')).toBe(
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
