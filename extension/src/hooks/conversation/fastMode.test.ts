import { afterEach, describe, expect, it, vi } from 'vitest'

import { makeBackendError } from '@/lib/backendError'
import { BUI_ACT_EVENT_MESSAGE, BUI_ACT_STEP_MESSAGE } from '@/services/act/protocol'
import type { ActEventMessage } from '@/services/act/protocol'

import { showTargetRing } from '@/execution/fast/targetRing'

import { createFastMode } from './fastMode'
import type { FastModeDeps } from './fastMode'

function setup(overrides: Partial<FastModeDeps> = {}) {
  const deps: FastModeDeps = {
    actions: vi.fn(),
    trace: vi.fn(),
    startTask: vi.fn(async () => true),
    abortTask: vi.fn(),
    pauseTask: vi.fn(),
    targetClicked: vi.fn(),
    onLook: vi.fn(),
    onStarted: vi.fn(),
    onHandoff: vi.fn(),
    onFailed: vi.fn(),
    ...overrides,
  }
  return { fast: createFastMode(deps), deps }
}

const ended = (fields: Partial<ActEventMessage & { event: 'ended' }>): ActEventMessage => ({
  type: BUI_ACT_EVENT_MESSAGE,
  event: 'ended',
  ending: 'done',
  transcript: 'draw a box round the price',
  spoken: [],
  ...fields,
})

function trusted<T extends Event>(event: T): T {
  Object.defineProperty(event, 'isTrusted', { value: true })
  return event
}

async function clickOnPage(fast: ReturnType<typeof createFastMode>) {
  const step = { index: 0, kind: 'click' as const, ref: '#1' }
  await fast.runStep({ type: BUI_ACT_STEP_MESSAGE, step, trusted: false }).catch(() => undefined)
  const later = performance.now() + 10_000
  vi.spyOn(performance, 'now').mockReturnValue(later)
}

afterEach(() => vi.restoreAllMocks())

const escape = () => new KeyboardEvent('keydown', { key: 'Escape' })

describe('createFastMode', () => {
  it('starts a task and lets the voice go back to idle', async () => {
    const { fast, deps } = setup()
    expect(await fast.start('send it')).toBe(true)
    expect(deps.startTask).toHaveBeenCalledWith('send it', undefined)
    expect(deps.onLook).toHaveBeenCalledWith('processing')
    expect(deps.onStarted).toHaveBeenCalled()
  })

  it('stops thinking when the task could not start', async () => {
    const { fast, deps } = setup({ startTask: async () => false })
    await fast.start('send it')
    expect(deps.onLook).toHaveBeenLastCalledWith(null)
  })

  it('hands the request on with its kind and reports failures', () => {
    const { fast, deps } = setup()
    fast.handle(ended({ ending: 'handoff', handoff: 'annotate' }))
    expect(deps.onHandoff).toHaveBeenCalledWith('draw a box round the price', 'annotate')
    const error = makeBackendError('busy')
    fast.handle(ended({ ending: 'failed', error }))
    expect(deps.onFailed).toHaveBeenCalledWith(error)
  })

  it('aborts on Escape only while a task runs', async () => {
    const { fast, deps } = setup()
    fast.onKey(escape())
    expect(deps.abortTask).not.toHaveBeenCalled()
    await fast.start('send it')
    fast.onKey(escape())
    expect(deps.abortTask).toHaveBeenCalledTimes(1)
    fast.handle(ended({}))
    fast.onKey(escape())
    expect(deps.abortTask).toHaveBeenCalledTimes(1)
  })

  it('shows speaking only while a clip really plays', () => {
    const { fast, deps } = setup()
    const speaking = (on: boolean) =>
      fast.handle({
        type: BUI_ACT_EVENT_MESSAGE,
        event: 'speaking',
        on,
        key: '0:0',
        durationMs: 900,
      })
    fast.handle({ type: BUI_ACT_EVENT_MESSAGE, event: 'round' })
    expect(deps.onLook).toHaveBeenLastCalledWith('processing')
    speaking(true)
    expect(deps.onLook).toHaveBeenLastCalledWith('speaking')
    speaking(false)
    expect(deps.onLook).toHaveBeenLastCalledWith('pointer')
    fast.handle(ended({}))
    expect(deps.onLook).toHaveBeenLastCalledWith(null)
  })
})

describe('createFastMode while a task runs', () => {
  it('hushes a running task instead of stopping it', async () => {
    const { fast, deps } = setup()
    fast.hush()
    expect(deps.pauseTask).not.toHaveBeenCalled()
    await fast.start('send it')
    fast.hush()
    expect(deps.pauseTask).toHaveBeenCalledWith('hush')
    expect(deps.abortTask).not.toHaveBeenCalled()
  })

  it('keeps explaining when the user clicks before Bui has touched the page', async () => {
    const { fast, deps } = setup()
    await fast.start('explain this')
    fast.onInput(trusted(new PointerEvent('pointerdown')))
    expect(deps.pauseTask).not.toHaveBeenCalled()
  })

  it('backs off when the user clicks while Bui is not acting, but not while it waits', async () => {
    const { fast, deps } = setup()
    await fast.start('send it')
    await clickOnPage(fast)
    const click = () => fast.onInput(trusted(new PointerEvent('pointerdown')))
    click()
    expect(deps.pauseTask).toHaveBeenCalledWith('takeover')
    fast.handle({ type: BUI_ACT_EVENT_MESSAGE, event: 'phase', phase: 'running' })
    fast.handle({ type: BUI_ACT_EVENT_MESSAGE, event: 'phase', phase: 'waiting' })
    click()
    expect(deps.pauseTask).toHaveBeenCalledTimes(1)
  })

  it('reports a click on the walkthrough ring as a hit', async () => {
    const { fast, deps } = setup()
    await fast.start('show me how')
    showTargetRing(null, { x: 100, y: 100 })
    fast.onInput(trusted(new PointerEvent('pointerdown', { clientX: 105, clientY: 95 })))
    expect(deps.targetClicked).toHaveBeenCalledWith(true)
    expect(deps.pauseTask).not.toHaveBeenCalled()
    showTargetRing(null, { x: 100, y: 100 })
    fast.onInput(trusted(new PointerEvent('pointerdown', { clientX: 400, clientY: 400 })))
    expect(deps.targetClicked).toHaveBeenLastCalledWith(false)
  })

  it('goes idle on Escape, even while waiting for a walkthrough click', async () => {
    const { fast, deps } = setup()
    await fast.start('show me')
    fast.handle({ type: BUI_ACT_EVENT_MESSAGE, event: 'phase', phase: 'waiting' })
    fast.onKey(escape())
    expect(deps.abortTask).toHaveBeenCalled()
    expect(deps.onLook).toHaveBeenLastCalledWith(null)
  })

  it('shows the paused look on takeover and listening after a hush', async () => {
    const { fast, deps } = setup()
    await fast.start('send it')
    await clickOnPage(fast)
    fast.onInput(trusted(new PointerEvent('pointerdown')))
    expect(deps.onLook).toHaveBeenLastCalledWith('pointer')
    fast.hush()
    fast.onVoice(true)
    expect(deps.onLook).toHaveBeenLastCalledWith('listening')
  })
})
