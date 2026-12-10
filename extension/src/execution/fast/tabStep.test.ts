import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { refForElement } from '@/browser/context/domTree'
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import type { ActStep } from '@/types/api/models.generated'

import { runTabStep } from './tabStep'
import { clearTargetRing, targetRingBox } from './targetRing'

function handlers(): ActionHandlers {
  return {
    onPointToElement: vi.fn(async () => true),
    onScrollToElement: vi.fn(async () => true),
    onClickElement: vi.fn(async () => true),
    onFillElement: vi.fn(async () => ({ found: true, valueConfirmed: true })),
  }
}

function field(type: string): string {
  const input = document.createElement('input')
  input.type = type
  input.setAttribute('aria-label', type === 'password' ? 'Password' : 'Name')
  document.body.append(input)
  return refForElement(input)
}

const shot = { width: 640, height: 400 }

const run = (step: Partial<ActStep>, actions: ActionHandlers) =>
  runTabStep(
    { index: 0, kind: 'click', ...step },
    { actions, pointAt: async () => undefined, trace: () => undefined, trusted: false, shot },
  )

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('runTabStep', () => {
  it('never fills a secret field', async () => {
    const actions = handlers()
    const ref = field('password')
    expect(await run({ kind: 'fill', ref, value: 'hunter2' }, actions)).toBe(
      'refused: secret field',
    )
    expect(actions.onFillElement).not.toHaveBeenCalled()
  })

  it('fills through the existing path without trusted input', async () => {
    const actions = handlers()
    const ref = field('text')
    expect(await run({ kind: 'fill', ref, value: 'Ada' }, actions)).toBe('value set')
    expect(actions.onFillElement).toHaveBeenCalledWith(ref, 'Ada')
  })

  it('reports a ref that is not on the page', async () => {
    expect(await run({ kind: 'click', ref: '#9999' }, handlers())).toBe('ref not found')
  })

  it('clicks with the existing click when trusted input is off', async () => {
    const actions = handlers()
    const ref = field('text')
    const outcome = run({ kind: 'click', ref }, actions)
    await vi.advanceTimersByTimeAsync(400)
    expect(await outcome).toMatch(/^ok/)
    expect(actions.onClickElement).toHaveBeenCalledWith(ref, undefined)
  })

  it('refuses keys it does not know', async () => {
    expect(await run({ kind: 'press', key: 'F13' }, handlers())).toBe('unknown key')
  })
})

describe('runTabStep for pointer steps', () => {
  it('clicks screenshot coordinates where they land on the page', async () => {
    const button = document.createElement('button')
    document.body.append(button)
    const clicked = vi.fn()
    button.addEventListener('dblclick', clicked)
    document.elementsFromPoint = () => [button]
    const outcome = run({ kind: 'click', x: 320, y: 200, count: 2 }, handlers())
    await vi.advanceTimersByTimeAsync(1000)
    expect(await outcome).toMatch(/^ok/)
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('needs a target for a click', async () => {
    expect(await run({ kind: 'click' }, handlers())).toBe('no target given')
  })

  it('types into the focused field without clearing it', async () => {
    const input = document.createElement('input')
    input.value = 'Hello'
    document.body.append(input)
    input.focus()
    input.setSelectionRange(5, 5)
    expect(await run({ kind: 'type', value: ' there' }, handlers())).toBe('typed into input')
    expect(input.value).toBe('Hello there')
  })

  it('presses a combo as a key event with its modifiers', async () => {
    const input = document.createElement('input')
    document.body.append(input)
    input.focus()
    const seen: string[] = []
    input.addEventListener('keydown', (event) => seen.push(`${event.metaKey} ${event.key}`))
    const outcome = run({ kind: 'press', key: 'Meta+A' }, handlers())
    await vi.advanceTimersByTimeAsync(400)
    await outcome
    expect(seen).toEqual(['true a'])
  })

  it('rings a walkthrough target and waits for the user', async () => {
    const ref = field('text')
    const outcome = run({ kind: 'target', ref, text: 'Name' }, handlers())
    await vi.advanceTimersByTimeAsync(500)
    expect(await outcome).toBe('ok, waiting for the user to click it')
    expect(targetRingBox()).not.toBeNull()
    clearTargetRing()
  })
})
