import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { DecideResult } from '@/services/decide'
import type { DoingMode } from '@/ai/turnAction'
import type { LastInteraction } from '@/session/lastInteraction'

import type { StepResult } from './stepTypes'

const elements: Record<string, HTMLElement> = {}
const decisions: DecideResult[] = []
const fieldValues: string[] = []
const calls = { decide: 0, act: 0, scroll: 0, vision: 0 }
const lastStep = { succeeded: false }
const pageLoads = { now: false }
const tripwireLines: string[] = []
const valueSources: { progress?: string[] }[] = []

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
  diffTripwires: () => [...tripwireLines],
  expandedByAction: () => [],
  checkedByAction: () => undefined,
}))
vi.mock('@/execution/outcome', () => ({
  observeOutcome: () => ({ succeeded: lastStep.succeeded, confidence: 'strong' }),
}))
vi.mock('@/services/decide', () => ({
  generateFieldContent: async () => ({ ok: true, data: 'Black Myth Wukong' }),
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
  buildJevAction: async (decision: DecideResult, source: { progress?: string[] }) => {
    valueSources.push(source)
    return {
      ok: true,
      data:
        decision.action === 'fill'
          ? { type: 'fill', target: decision.target, value: 'hello' }
          : { type: decision.action, target: decision.target },
    }
  },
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

async function run(
  script: DecideResult[],
  userWords = 'open it',
  finalAction?: 'save',
  carriedOver?: LastInteraction,
  mode?: DoingMode,
) {
  decisions.splice(0, decisions.length, ...script)
  const result: StepResult = {
    verification: {
      urlChanged: pageLoads.now,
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
    finalAction,
    mode,
    lastInteraction: carriedOver,
    startIteration: carriedOver ? 0 : undefined,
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
  lastStep.succeeded = false
  pageLoads.now = false
  tripwireLines.splice(0)
  valueSources.splice(0)
  fieldValues.splice(0)
  for (const key of Object.keys(elements)) delete elements[key]
  const open = document.createElement('button')
  open.textContent = 'Open'
  const send = document.createElement('button')
  send.textContent = 'Send'
  elements.b1 = open
  elements.b2 = send
  const saveAndContinue = document.createElement('button')
  saveAndContinue.textContent = 'Save & Continue'
  elements.b3 = saveAndContinue
  const save = document.createElement('button')
  save.textContent = 'Save'
  elements.b4 = save
  document.body.innerHTML =
    '<form><input id="name"></form><a id="away" href="/elsewhere">Products</a>'
  elements.t1 = document.getElementById('name')!
  elements.a1 = document.getElementById('away')!
  const password = document.createElement('input')
  password.type = 'password'
  elements.p1 = password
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
    expect(
      await run([decision({ action: 'fill', target: 't1' }), done(), done()]),
    ).toMatchSnapshot()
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

  it('never presses a final button in a hidden tab, even one the user allowed', async () => {
    const save = decision({
      target: 'b4',
      targetRanking: [{ id: 'b4', label: 'button Save', probability: 0.95 }],
    })
    expect(await run([save], 'save it', 'save', undefined, 'quiet')).toMatchObject({
      ending: 'left-for-user',
      detail: { verb: 'save' },
      steps: [],
    })
  })

  it('keeps a hidden tab on the site instead of running a web search', async () => {
    const outcome = await run(
      [decision(), decision({ action: 'search', target: undefined }), done()],
      'check Wukong',
      undefined,
      undefined,
      'quiet',
    )
    expect(outcome).toMatchObject({
      ending: 'done',
      steps: ['click b1'],
      calls: { decide: 3, act: 1 },
    })
  })

  it('presses a final button the user allowed on screen', async () => {
    const save = decision({
      target: 'b4',
      targetRanking: [{ id: 'b4', label: 'button Save', probability: 0.95 }],
    })
    const outcome = await run([save, done()], 'save it', 'save')
    expect(outcome.steps).toHaveLength(1)
  })

  it('recovers from repeating a step, then gives up', async () => {
    expect(
      await run([decision(), decision(), decision(), decision(), decision()]),
    ).toMatchSnapshot()
  })

  it('finishes after one quiet re-decide when Jev repeats a step that worked', async () => {
    lastStep.succeeded = true
    expect(await run([decision(), decision(), done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1'],
      calls: { decide: 3, scroll: 0, vision: 0 },
    })
  })

  it('carries on after Save & Continue instead of stopping at the first part', async () => {
    const save = decision({
      target: 'b3',
      targetRanking: [{ id: 'b3', label: 'button Save & Continue', probability: 0.95 }],
    })
    expect(
      await run([save, done(), decision(), done()], 'fill it all and save', 'save'),
    ).toMatchObject({
      ending: 'done',
      steps: ['click b3', 'click b1'],
    })
  })

  it('lets Jev fix a form error instead of stopping', async () => {
    const fixIt = decision({
      blocker: 'validation_error',
      blockerConfidence: 0.9,
      action: 'fill',
      target: 't1',
    })
    expect(await run([decision(), fixIt, done(), done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1', 'fill t1'],
    })
  })

  it('stops on a form error when Jev would only press the same button again', async () => {
    const again = decision({ blocker: 'validation_error', blockerConfidence: 0.9 })
    expect(await run([decision(), again])).toMatchObject({
      ending: 'blocked',
      detail: { blocker: 'validation_error' },
    })
  })

  it('does not call a step on a new page a repeat of one on the old page', async () => {
    lastStep.succeeded = true
    pageLoads.now = true
    expect(await run([decision(), decision(), done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1', 'click b1'],
    })
  })

  it('tells the value writer what the task has already done', async () => {
    await run([decision(), decision({ action: 'fill', target: 't1' }), done()])
    expect(valueSources[0]?.progress).toEqual([])
    expect(valueSources[1]?.progress).toEqual([expect.stringContaining('clicked')])
  })

  it('opens a menu again when the last click closed it', async () => {
    tripwireLines.push('acted element expanded: true → false')
    expect(await run([decision(), decision(), done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1', 'click b1'],
    })
  })

  it('does not let a follow on job finish before doing anything', async () => {
    const earlier = { userRequest: 'create Pro', action: { type: 'click', target: 'b2' } }
    expect(
      await run([done(), decision(), done()], 'open it', undefined, earlier as LastInteraction),
    ).toMatchObject({ ending: 'done', steps: ['click b1'] })
  })

  it('tries a button again once something else was fixed in between', async () => {
    const fill = decision({ action: 'fill', target: 't1' })
    expect(await run([decision(), fill, decision(), done(), done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1', 'fill t1', 'click b1'],
    })
  })

  it('does not walk away from a form it filled without saving it', async () => {
    const fill = decision({ action: 'fill', target: 't1' })
    const leave = decision({ target: 'a1' })
    expect(await run([fill, leave, decision(), done()])).toMatchObject({
      ending: 'done',
      steps: ['fill t1', 'click b1'],
    })
  })

  it('does not call it done with a filled form left unsaved when saving was allowed', async () => {
    const fill = decision({ action: 'fill', target: 't1' })
    expect(await run([fill, done(), decision(), done()], 'create it', 'save')).toMatchObject({
      ending: 'done',
      steps: ['fill t1', 'click b1'],
    })
  })

  it('skips a password field and carries on with the rest', async () => {
    const password = decision({ action: 'fill', target: 'p1' })
    expect(await run([decision(), password, done()])).toMatchObject({
      ending: 'done',
      steps: ['click b1'],
    })
  })

  it('still refuses when Jev insists on the password', async () => {
    const password = () => decision({ action: 'fill', target: 'p1' })
    expect(await run([decision(), password(), password(), password(), password()])).toMatchObject({
      ending: 'refused',
      detail: { reason: 'secret-field' },
    })
  })

  it('tries vision on a thin page before acting', async () => {
    expect(await run([decision({ candidateCount: 2 }), done()])).toMatchSnapshot()
  })

  it('does not call it done when a field Bui set went back to its old value', async () => {
    fieldValues.push('Sun 04 Oct', 'Thu 01 Oct', 'Thu 01 Oct', 'Sun 04 Oct')
    expect(
      await run([decision({ action: 'fill', target: 't1' }), decision(), done(), done()]),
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
