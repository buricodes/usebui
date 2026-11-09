import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { JevLoopEnding, JevLoopOutcome } from '@/execution/jevTypes'

import type { DoingRun } from './useDoingLoop'

const requestTaskSteps = vi.fn()

vi.mock('@/services/decide', () => ({
  requestTaskSteps: (request: unknown) => requestTaskSteps(request),
}))
vi.mock('@/services/trace/traceClient', () => ({ traceJev: () => undefined }))

const { nextStep, runEveryStep, withSteps } = await import('./taskSteps')

const base: DoingRun = {
  taskId: 't',
  goal: 'Delete Pro, then create Pro and Plus',
  userWords: 'delete pro, create pro and plus',
}

function outcome(ending: JevLoopEnding, label: string): JevLoopOutcome {
  return {
    ending,
    steps: [{ targetLabel: label }],
    notes: { memory: `${label} worked`, plan: ['old plan'], path: [`clicked ${label}`] },
  } as unknown as JevLoopOutcome
}

beforeEach(() => {
  requestTaskSteps.mockReset()
})

describe('withSteps', () => {
  it('splits a task with several results into steps, starting with the first', async () => {
    requestTaskSteps.mockResolvedValue({
      ok: true,
      data: ['Delete Pro', 'Create Pro', 'Create Plus'],
    })
    expect(await withSteps(base)).toMatchObject({
      goal: 'Delete Pro',
      laterSteps: ['Create Pro', 'Create Plus'],
    })
  })

  it('keeps a one step task, or one whose split failed, as it was', async () => {
    requestTaskSteps.mockResolvedValue({ ok: true, data: ['Open settings'] })
    expect(await withSteps({ ...base, goal: 'Open settings' })).toMatchObject({
      goal: 'Open settings',
      laterSteps: [],
    })
    requestTaskSteps.mockResolvedValue({ ok: false, error: { reason: 'network' } })
    expect(await withSteps(base)).toMatchObject({ goal: base.goal, laterSteps: [] })
  })

  it('never splits again on a resumed task, a rescue or a walk through', async () => {
    await withSteps({ ...base, laterSteps: ['Create Plus'] })
    await withSteps({ ...base, startIteration: 3 })
    await withSteps({ ...base, rescued: true })
    await withSteps({ ...base, mode: 'demo' })
    expect(requestTaskSteps).not.toHaveBeenCalled()
  })
})

describe('runEveryStep', () => {
  it('gives Jev one step at a time and reports all of them at the end', async () => {
    requestTaskSteps.mockResolvedValue({
      ok: true,
      data: ['Delete Pro', 'Create Pro', 'Create Plus'],
    })
    const goals: string[] = []
    const runOne = async (run: DoingRun) => {
      goals.push(run.goal)
      return outcome('done', run.goal)
    }
    const { outcome: last } = await runEveryStep(base, runOne, new AbortController().signal)
    expect(goals).toEqual(['Delete Pro', 'Create Pro', 'Create Plus'])
    expect(last.steps).toHaveLength(3)
  })

  it('stops at the step that did not finish', async () => {
    requestTaskSteps.mockResolvedValue({
      ok: true,
      data: ['Delete Pro', 'Create Pro', 'Create Plus'],
    })
    const goals: string[] = []
    const runOne = async (run: DoingRun) => {
      goals.push(run.goal)
      return outcome(run.goal === 'Create Pro' ? 'blocked' : 'done', run.goal)
    }
    const { outcome: last, run } = await runEveryStep(base, runOne, new AbortController().signal)
    expect(goals).toEqual(['Delete Pro', 'Create Pro'])
    expect(last.ending).toBe('blocked')
    expect(run.laterSteps).toEqual(['Create Plus'])
  })
})

describe('nextStep', () => {
  it('carries what Bui learned into the next step, but not the old plan', () => {
    const next = nextStep({ ...base, laterSteps: ['Create Plus'] }, outcome('done', 'Create'))
    expect(next?.notes).toEqual({ memory: 'Create worked', path: ['clicked Create'] })
  })
})
