import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DecideResult } from '@/services/decide'

vi.mock('@/browser/dom', () => ({ isVisible: () => true }))
vi.mock('@/browser/context/domTree', () => ({
  refForElement: (element: HTMLElement) => `#${element.id}`,
}))

const { pageScrollDecision, wantsPageScroll } = await import('./pageScroll')

afterEach(() => document.body.replaceChildren())

function decision(fields: Partial<DecideResult>): DecideResult {
  return { action: 'scroll', source: 'navigator', ...fields } as DecideResult
}

function paragraph(id: string, top: number): HTMLElement {
  const element = document.createElement('p')
  element.id = id
  element.getBoundingClientRect = () => ({ top }) as DOMRect
  document.body.append(element)
  return element
}

describe('wantsPageScroll', () => {
  it('takes only a navigator scroll with no target', () => {
    expect(wantsPageScroll(decision({}))).toBe(true)
    expect(wantsPageScroll(decision({ target: '#4' }))).toBe(false)
    expect(wantsPageScroll(decision({ source: 'jev' }))).toBe(false)
    expect(wantsPageScroll(decision({ action: 'click' }))).toBe(false)
  })
})

describe('pageScrollDecision', () => {
  it('scrolls to the first thing below the screen', () => {
    paragraph('seen', 10)
    paragraph('below', window.innerHeight + 40)
    paragraph('further', window.innerHeight * 3)
    expect(pageScrollDecision(decision({})).target).toBe('#below')
  })

  it('leaves the decision alone when nothing is further down', () => {
    paragraph('seen', 10)
    expect(pageScrollDecision(decision({})).target).toBeUndefined()
  })
})
