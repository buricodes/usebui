import { describe, expect, it } from 'vitest'

import type { TaskCard } from '@/execution/fast/taskCards'

import { errandPanel } from './errandPanel'

const card: TaskCard = {
  taskId: 't1',
  tabId: 1,
  goal: "Compare the two light bars from the user's results: 1) Focus",
  step: '',
  rounds: 5,
  activity: 'done',
  background: true,
  startedAt: 1,
  summary: 'Light bars compared\n\n| | Focus |\n|---|---|\n| Price | ₹3,799 |',
  page: { title: 'Amazon.in', host: 'amazon.in' },
}

describe('errandPanel', () => {
  it('turns a finished errand report into a panel to keep', () => {
    const view = errandPanel(card)
    expect(view?.goal).toBe('Compare the two light bars')
    expect(view?.parts.map((part) => part.kind)).toEqual(['heading', 'table'])
    expect(view?.source.host).toBe('amazon.in')
  })

  it('has nothing to keep without a report', () => {
    expect(errandPanel({ ...card, summary: undefined })).toBeNull()
  })
})
