import { describe, expect, it } from 'vitest'

import type { TaskCard } from '@/execution/fast/taskCards'

import { glanceNoteText, peekNoteText } from './errandNotes'

const card = (fields: Partial<TaskCard>): TaskCard => ({
  taskId: 't',
  tabId: 1,
  goal: 'Find standing desks',
  step: 'Reading reviews',
  rounds: 1,
  activity: 'acting',
  background: true,
  startedAt: 0,
  ...fields,
})

describe('errand notes', () => {
  it('give one line per running errand at the cursor', () => {
    const text = glanceNoteText([card({}), card({ goal: 'Find a walk', activity: 'waiting' })])
    expect(text.split('\n')).toHaveLength(2)
    expect(text).toContain('needs a yes')
  })

  it('say where the errand is, what it found and what it is doing', () => {
    const text = peekNoteText(
      card({ page: { host: 'amazon.in', title: 'Desks' }, noted: 'Two under £400' }),
    )
    expect(text).toBe('on amazon.in\nfound: Two under £400\nnow: Reading reviews')
  })

  it('skip what is not known yet', () => {
    expect(peekNoteText(card({ step: '' }))).toBe('now: getting started')
  })
})
