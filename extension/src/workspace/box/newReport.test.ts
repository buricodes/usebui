import { describe, expect, it } from 'vitest'

import type { TaskCard } from '@/execution/fast/taskCards'

import { newReport } from './newReport'

const running: TaskCard = {
  taskId: 'desks',
  tabId: -1,
  goal: 'Standing desks',
  step: 'Comparing prices',
  rounds: 1,
  activity: 'acting',
  background: true,
  startedAt: 1,
}
const finished: TaskCard = { ...running, activity: 'done', summary: 'Three desks under £400' }

describe('newReport', () => {
  it('finds the helper that just finished with a report', () => {
    expect(newReport([running], [finished])?.taskId).toBe('desks')
  })

  it('ignores reports that were already there when the page loaded', () => {
    expect(newReport([], [finished])).toBeNull()
    expect(newReport([finished], [finished])).toBeNull()
  })

  it('ignores helpers that stopped, failed or ended without a report', () => {
    expect(newReport([running], [{ ...running, activity: 'failed' }])).toBeNull()
    expect(newReport([running], [{ ...running, activity: 'done' }])).toBeNull()
  })

  it('ignores tasks Bui did on the user tab', () => {
    const onTab = { ...running, background: false }
    expect(newReport([onTab], [{ ...finished, background: false }])).toBeNull()
  })
})
