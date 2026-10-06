import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { DecideResult } from '@/services/decide'

import type { StepResult } from './stepTypes'

const elements: Record<string, HTMLElement> = {}
const decisions: DecideResult[] = []
const fieldValues: string[] = []
const calls = { decide: 0, act: 0, scroll: 0, vision: 0 }

vi.mock('@/browser/context', () => ({ getBrowserContext: () => ({}) }))
vi.mock('@/browser/context/domTree', () => ({
  buildContextSnapshot: () => {
    const value = fieldValues.shift()
    const children = value === undefined ? [] : [{ role: 'text', name: 'Date', ref: 't1', value }]
    return { tree: { role: 'root', children }, elements: new Map() }
  },
  describeRefTarget: (ref: string) => `button ${elements[ref]?.textContent ?? ref}`,
  elementAtPoint: () => null,
  fingerprintOfRef: (ref: string) => `fp-${ref}`,
  refForElement: () => 'r9',
  resolveByRef: (ref: string) => elements[ref] ?? null,
  toRef: (target: string) => target,
}))
vi.mock('@/browser/context/diffContext', () => ({
  diffContextSnapshots: () => ['something changed'],
  findFocusRefs: () => [],
  formatChangesForModel: (changes: string[]) => changes,
}))
vi.mock('@/execution/outcome/tripwires', () => ({
  readTripwires: () => ({}),
  diffTripwires: () => [],
  expandedByAction: () => [],
  checkedByAction: () => undefined,
}))
vi.mock('@/execution/outcome', () => ({
  observeOutcome: () => ({ succeeded: false, confidence: 'strong' }),
}))
vi.mock('@/services/decide', () => ({
  requestNextAction: async () => {
    calls.decide += 1
    const next = decisions.shift()
    return next
      ? { ok: true, data: next }
      : { ok: false, error: { reason: 'internal', message: 'out', retryable: false } }
  },
}))
vi.mock('@/services/locate/locateClient', () => ({
  requestLocate: async () => {
    calls.vision += 1
    return null
  },
}))
vi.mock('@/services/trace/traceClient', () => ({ traceJev: () => undefined }))
vi.mock('@/verification/waitForSettle', () => ({ waitForSettle: async () => ({ waitedMs: 0 }) }))
vi.mock('./jevLive', () => ({
  jevLive: new Proxy({}, { get: () => () => undefined }),
}))
vi.mock('./buildJevAction', () => ({
  buildJevAction: async (decision: DecideResult) => ({
    ok: true,
    data:
      decision.action === 'fill'
        ? { type: 'fill', target: decision.target, value: 'hello' }
        : { type: decision.action, target: decision.target },
  }),
}))

const { runJevContinuationLoop } = await import('./jevContinuationLoop')

function decision(overrides: Partial<DecideResult> = {}): DecideResult {
  return {
    isActionable: 1,
    action: 'click',
    target: 'b1',
    confidence: 0.9,
    goalProbability: 0.1,
    stuckProbability: 0,
    targetConfidence: 0.95,
    targetRanking: [{ id: 'b1', label: 'button Open', probability: 0.95 }],
    candidateCount: 10,
    focused: false,
    goalDone: 0.1,
    lastStepOk: 1,
    multipleItems: 0,
    blockerConfidence: 0,
    latencyMs: 0,
    costUsd: 0,
    inputTokens: 0,
    ...overrides,
  }
}

const done = () =>
  decision({ action: 'done', target: undefined, goalDone: 0.95, goalProbability: 0.95 })

async function run(script: DecideResult[], userWords = 'open it') {
  decisions.splice(0, decisions.length, ...script)
  const result: StepResult = {
    verification: {
      urlChanged: false,
      titleChanged: false,
      focusedElementChanged: false,
      dialogsChanged: true,
      contextChanged: true,
    },
    events: [],
    settle: { waitedMs: 0 },
  } as unknown as StepResult
  const outcome = await runJevContinuationLoop({
    taskId: 'task',
    userRequest: 'open the first email',
    userWords,
    executeStep: async () => {
      calls.act += 1
      return result
    },
    onStep: () => undefined,
    readRelatedStatus: async () => undefined,
    signal: new AbortController().signal,
  })
  return {
    ending: outcome.ending,
    detail: outcome.detail,
    steps: outcome.steps.map((step) =>
      `${step.action.type} ${'target' in step.action ? step.action.target : ''}`.trim(),
    ),
    calls: { ...calls },
    leftOver: decisions.length,
  }
}

beforeEach(() => {
  Object.assign(calls, { decide: 0, act: 0, scroll: 0, vision: 0 })
  fieldValues.splice(0)
  for (const key of Object.keys(elements)) delete elements[key]
  const open = document.createElement('button')
  open.textContent = 'Open'
  const send = document.createElement('button')
  send.textContent = 'Send'
  elements.b1 = open
  elements.b2 = send
  elements.t1 = document.createElement('input')
  window.scrollBy = (() => {
    calls.scroll += 1
  }) as typeof window.scrollBy
})

describe('runJevContinuationLoop', () => {
  it('acts, then ends when Jev says done', async () => {
    expect(await run([decision(), done()])).toMatchSnapshot()
  })

  it('stops on a blocker', async () => {
    expect(await run([decision({ blocker: 'login', blockerConfidence: 0.9 })])).toMatchSnapshot()
  })

  it('stops when the page is not actionable', async () => {
    expect(await run([decision({ isActionable: 0.2 })])).toMatchSnapshot()
  })

  it('recovers twice, tries vision, then gives up when stuck', async () => {
    const stuck = () => decision({ stuckProbability: 0.9 })
    expect(await run([stuck(), stuck(), stuck(), stuck()])).toMatchSnapshot()
  })

  it('retries once, then tries vision, when asked to type into something that is not a field', async () => {
    const fill = () => decision({ action: 'fill', target: 'b1' })
    expect(await run([fill(), fill(), fill()])).toMatchSnapshot()
  })

  it('types into a real field', async () => {
    expect(await run([decision({ action: 'fill', target: 't1' }), done()])).toMatchSnapshot()
  })

  it('asks for consent before a final action the user did not approve', async () => {
    const send = decision({
      target: 'b2',
      targetRanking: [{ id: 'b2', label: 'button Send', probability: 0.95 }],
    })
    expect(await run([send])).toMatchSnapshot()
  })

  it('leaves the final button to the user who asked for a draft', async () => {
    const send = decision({
      target: 'b2',
      targetRanking: [{ id: 'b2', label: 'button Send', probability: 0.95 }],
    })
    expect(await run([send], "fill it in, I'll send it myself")).toMatchObject({
      ending: 'left-for-user',
      detail: { verb: 'send' },
    })
  })

  it('recovers from repeating a step, then gives up', async () => {
    expect(
      await run([decision(), decision(), decision(), decision(), decision()]),
    ).toMatchSnapshot()
  })

  it('tries vision on a thin page before acting', async () => {
    expect(await run([decision({ candidateCount: 2 }), done()])).toMatchSnapshot()
  })

  it('does not call it done when a field Bui set went back to its old value', async () => {
    fieldValues.push('Sun 04 Oct', 'Thu 01 Oct', 'Thu 01 Oct', 'Sun 04 Oct')
    expect(
      await run([decision({ action: 'fill', target: 't1' }), decision(), done()]),
    ).toMatchObject({
      ending: 'value-lost',
      detail: { label: 'Date' },
      steps: ['fill t1', 'click b1'],
    })
  })

  it('ends when the decide request fails', async () => {
    expect(await run([])).toMatchSnapshot()
  })
})
