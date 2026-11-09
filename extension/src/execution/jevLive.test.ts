import { describe, expect, it } from 'vitest'

import { isJevThinking } from './jevLive'
import type { JevLiveState } from './jevLive'

const base: Omit<JevLiveState, 'phase'> = {
  taskId: 't',
  goal: 'g',
  userWords: '',
  steps: [],
  notes: [],
  startedAt: 0,
  updatedAt: 0,
}

describe('isJevThinking', () => {
  it('is thinking only while Jev works out the next step', () => {
    expect(isJevThinking({ ...base, phase: 'deciding' })).toBe(true)
    expect(isJevThinking({ ...base, phase: 'acting' })).toBe(false)
    expect(isJevThinking({ ...base, phase: 'settling' })).toBe(false)
    expect(isJevThinking({ ...base, phase: 'ended' })).toBe(false)
    expect(isJevThinking(null)).toBe(false)
  })
})
