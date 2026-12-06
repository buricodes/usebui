import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActTask } from './actTask'
import { rememberTask } from './rememberTask'

const saved = vi.hoisted(() => ({ memory: null as unknown }))

vi.mock('../stores/conversationMemoryStore', () => ({
  loadMemory: vi.fn(async () => null),
  saveMemory: vi.fn(async (_tabId: number, memory: unknown) => {
    saved.memory = memory
  }),
}))

const task = {
  tabId: 3,
  transcript: 'can you sketch how a HashMap looks?',
  done: [],
  lastTitle: 'Java notes',
}

describe('rememberTask', () => {
  beforeEach(() => {
    saved.memory = null
  })

  it('keeps a handed off round, with what was handed off', async () => {
    await rememberTask(task as unknown as ActTask, {
      ending: 'handoff',
      handoff: 'annotate',
      transcript: 'Sketch how a Java HashMap looks inside',
      spoken: ['Ooh, fun one. Let me sketch a HashMap for you.'],
    })
    expect(saved.memory).toEqual({
      summary: '',
      recentTurns: [
        {
          user: 'can you sketch how a HashMap looks?',
          bui: 'Ooh, fun one. Let me sketch a HashMap for you.',
          page: 'Java notes',
          did: ['annotate: Sketch how a Java HashMap looks inside'],
        },
      ],
    })
  })

  it('skips a round where Bui said nothing', async () => {
    await rememberTask(task as unknown as ActTask, { ending: 'done', transcript: '', spoken: [] })
    expect(saved.memory).toBeNull()
  })
})
