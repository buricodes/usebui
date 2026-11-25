import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import { AUDIO_WAIT_MS, DEFAULT_GAP_MS, actionGapMs, createStepSequencer } from './stepSequencer'
import type { SequencerDeps, SequencerVoice } from './stepSequencer'

const say = (index: number, text: string): ActStep => ({ index, kind: 'say', text })
const click = (index: number): ActStep => ({ index, kind: 'click', ref: `#${index}` })

type Events = string[]

function fakeVoice(events: Events, clips: Map<string, number>) {
  let idle = Promise.resolve()
  const voice: SequencerVoice = {
    idle: () => idle,
    arrived: async (key, withinMs) => {
      if (clips.has(key)) return 'b64'
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, withinMs)))
      return clips.has(key) ? 'b64' : null
    },
    speak: async (key) => {
      const seconds = clips.get(key) ?? 0
      events.push(`speak ${key} at ${Date.now()}`)
      idle = new Promise((resolve) => setTimeout(resolve, seconds * 1000))
      return seconds
    },
    caption: (key) => events.push(`caption ${key} at ${Date.now()}`),
  }
  return voice
}

function setup(clips: Record<string, number> = {}) {
  const events: Events = []
  let stopped = false
  const deps: SequencerDeps = {
    run: async (step) => {
      events.push(`${step.kind} ${step.index} at ${Date.now()}`)
      return `${step.kind} ${step.index}: ok`
    },
    voice: fakeVoice(events, new Map(Object.entries(clips))),
    keyOf: (step) => `0:${step.index}`,
    onSay: () => undefined,
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    now: () => Date.now(),
    isStopped: () => stopped,
  }
  return { sequencer: createStepSequencer(deps), events, stop: () => (stopped = true) }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(0)
})
afterEach(() => vi.useRealTimers())

describe('actionGapMs', () => {
  it('spreads actions over most of the line, within limits', () => {
    expect(actionGapMs(2, 2)).toBe(800)
    expect(actionGapMs(2, 10)).toBe(250)
    expect(actionGapMs(10, 1)).toBe(900)
    expect(actionGapMs(null, 3)).toBe(DEFAULT_GAP_MS)
  })
})

describe('createStepSequencer', () => {
  it('starts the actions of a line when its audio starts, spaced over the line', async () => {
    const { sequencer, events } = setup({ '0:0': 2 })
    sequencer.push(say(0, 'Opening the menu'))
    sequencer.push(click(1))
    sequencer.push(click(2))
    sequencer.close()
    await vi.advanceTimersByTimeAsync(3000)
    expect(events).toEqual(['speak 0:0 at 0', 'click 1 at 0', 'click 2 at 800'])
  })

  it('starts the next line only after the previous one finished', async () => {
    const { sequencer, events } = setup({ '0:0': 1, '0:2': 1 })
    sequencer.push(say(0, 'First'))
    sequencer.push(click(1))
    sequencer.push(say(2, 'Second'))
    sequencer.push(click(3))
    sequencer.close()
    await vi.advanceTimersByTimeAsync(3000)
    expect(events).toEqual([
      'speak 0:0 at 0',
      'click 1 at 0',
      'speak 0:2 at 1000',
      'click 3 at 1000',
    ])
  })

  it('shows the caption and carries on when audio is late', async () => {
    const { sequencer, events } = setup()
    sequencer.push(say(0, 'Hello'))
    sequencer.push(click(1))
    sequencer.close()
    await vi.advanceTimersByTimeAsync(AUDIO_WAIT_MS)
    expect(events).toEqual([`caption 0:0 at ${AUDIO_WAIT_MS}`, `click 1 at ${AUDIO_WAIT_MS}`])
  })

  it('logs the line and the actions, and stops at the terminal step', async () => {
    const { sequencer, events } = setup({ '0:0': 1 })
    sequencer.push(say(0, 'On it'))
    sequencer.push(click(1))
    sequencer.push({ index: 2, kind: 'next', text: 'check' })
    sequencer.push(click(3))
    await vi.advanceTimersByTimeAsync(2000)
    const round = await sequencer.finished()
    expect(round.terminal?.kind).toBe('next')
    expect(round.log).toEqual(['said "On it"', 'click 1: ok'])
    expect(events).not.toContain('click 3 at 0')
  })

  it('runs actions with no line at the default pace and stops when told', async () => {
    const { sequencer, events, stop } = setup()
    sequencer.push(click(0))
    sequencer.push(click(1))
    await vi.advanceTimersByTimeAsync(DEFAULT_GAP_MS)
    stop()
    sequencer.push(click(2))
    sequencer.close()
    await vi.advanceTimersByTimeAsync(2000)
    expect(events).toEqual(['click 0 at 0', `click 1 at ${DEFAULT_GAP_MS}`])
  })
})
