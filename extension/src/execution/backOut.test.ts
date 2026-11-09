import { afterEach, describe, expect, it } from 'vitest'

import { resolveByRef } from '@/browser/context/domTree'
import type { DecideResult } from '@/services/decide'

import { backOutDecision, wantsBackOut } from './backOut'

afterEach(() => document.body.replaceChildren())

function decision(fields: Partial<DecideResult>): DecideResult {
  return { action: 'back', source: 'navigator', ...fields } as DecideResult
}

function menu(): HTMLElement {
  const layer = document.createElement('div')
  layer.setAttribute('role', 'menu')
  layer.textContent = 'Move work item'
  document.body.append(layer)
  return layer
}

describe('wantsBackOut', () => {
  it('takes a navigator back or a key press with no target', () => {
    expect(wantsBackOut(decision({}))).toBe(true)
    expect(wantsBackOut(decision({ action: 'press', key: 'Escape' }))).toBe(true)
    expect(wantsBackOut(decision({ action: 'press', key: 'Enter', target: '#4' }))).toBe(false)
    expect(wantsBackOut(decision({ source: 'jev' }))).toBe(false)
  })
})

describe('backOutDecision', () => {
  it('presses Escape on the open menu instead of leaving the page', () => {
    const layer = menu()
    const out = backOutDecision(decision({}), layer)
    expect(out.decision).toMatchObject({ action: 'press', key: 'Escape' })
    expect(resolveByRef(out.decision.target!)).toBe(layer)
  })

  it('goes back a page when nothing is open', () => {
    expect(backOutDecision(decision({}), null).decision.action).toBe('back')
  })

  it('gives a key press with no target somewhere to land', () => {
    const out = backOutDecision(decision({ action: 'press', key: 'Escape' }), null)
    expect(resolveByRef(out.decision.target!)).toBe(document.body)
  })
})
