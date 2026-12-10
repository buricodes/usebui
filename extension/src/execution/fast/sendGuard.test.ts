import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { refForElement } from '@/browser/context/domTree'
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import type { ActStep } from '@/types/api/models.generated'

import { SEND_REFUSED } from './sendGuard'
import { runTabStep } from './tabStep'

function handlers(): ActionHandlers {
  return {
    onPointToElement: vi.fn(async () => true),
    onScrollToElement: vi.fn(async () => true),
    onClickElement: vi.fn(async () => true),
    onFillElement: vi.fn(async () => ({ found: true, valueConfirmed: true })),
  }
}

function composer(): HTMLElement {
  const box = document.createElement('div')
  box.setAttribute('contenteditable', 'true')
  box.setAttribute('role', 'textbox')
  box.setAttribute('aria-label', 'Message to lief-staging-error-monitor')
  box.tabIndex = 0
  document.body.append(box)
  box.focus()
  return box
}

function searchBox(): HTMLInputElement {
  const input = document.createElement('input')
  input.setAttribute('aria-label', 'Search')
  document.body.append(input)
  input.focus()
  return input
}

const run = (step: Partial<ActStep>, guardSends: boolean) => {
  const outcome = runTabStep(
    { index: 0, kind: 'press', ...step },
    {
      actions: handlers(),
      pointAt: async () => undefined,
      trace: () => undefined,
      trusted: false,
      guardSends,
    },
  )
  void vi.advanceTimersByTimeAsync(1000)
  return outcome
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('helper steps in a message box', () => {
  it('refuses Enter, which would send the message', async () => {
    const box = composer()
    const keys: string[] = []
    box.addEventListener('keydown', (event) => keys.push(event.key))
    expect(await run({ key: 'Enter' }, true)).toBe(SEND_REFUSED)
    expect(await run({ key: 'Meta+Enter' }, true)).toBe(SEND_REFUSED)
    expect(keys).toEqual([])
  })

  it('allows Shift+Enter, which only starts a new line', async () => {
    composer()
    expect(await run({ key: 'Shift+Enter' }, true)).toMatch(/^ok/)
  })

  it('refuses typing a new line, and types nothing', async () => {
    const box = composer()
    expect(await run({ kind: 'type', value: 'from:shrirang AI\n' }, true)).toBe(SEND_REFUSED)
    expect(box.textContent).toBe('')
  })

  it('refuses a fill that ends in a new line', async () => {
    const ref = refForElement(composer())
    expect(await run({ kind: 'fill', ref, value: 'hello\n' }, true)).toBe(SEND_REFUSED)
  })

  it('says which field the text went into', async () => {
    composer()
    document.execCommand = () => true
    expect(await run({ kind: 'type', value: 'from:shrirang AI' }, true)).toBe(
      'typed into textbox "Message to lief-staging-error-monitor"',
    )
  })

  it('says where a key was pressed', async () => {
    searchBox()
    expect(await run({ key: 'Enter' }, true)).toMatch(/pressed in input "Search"$/)
  })

  it('leaves Bui itself free to press Enter for the user', async () => {
    composer()
    expect(await run({ key: 'Enter' }, false)).toMatch(/^ok/)
  })
})

describe('type with a ref', () => {
  it('puts the focus in that field before typing', async () => {
    composer()
    const input = document.createElement('input')
    input.setAttribute('aria-label', 'Search')
    document.body.append(input)
    const ref = refForElement(input)
    expect(await run({ kind: 'type', ref, value: 'shrirang' }, true)).toBe(
      'typed into input "Search"',
    )
    expect(input.value).toBe('shrirang')
  })
})
