import { describe, expect, it } from 'vitest'

import type { TaskCard } from '@/execution/fast/taskCards'

import { trailItems } from './errandTrail'

const base: TaskCard = {
  taskId: 'a1',
  tabId: -1,
  goal: 'Desks',
  step: '',
  rounds: 0,
  activity: 'acting',
  background: true,
  startedAt: 0,
}

describe('trailItems', () => {
  it("follows an agent's plan", () => {
    const plan = [
      { step: 'Search', status: 'completed' as const },
      { step: 'Compare', status: 'in_progress' as const },
      { step: 'Report', status: 'pending' as const },
    ]
    expect(trailItems({ ...base, plan }).map((item) => item.state)).toEqual(['done', 'now', 'next'])
    const finished = trailItems({ ...base, plan, activity: 'done' })
    expect(finished.map((item) => item.state)).toEqual(['done', 'done', 'next'])
  })

  it('marks the last step of a running trail as now', () => {
    const items = trailItems({ ...base, trail: ['Opened the shop', 'Searched desks'] })
    expect(items).toEqual([
      { text: 'Opened the shop', state: 'done' },
      { text: 'Searched desks', state: 'now' },
    ])
  })
})
