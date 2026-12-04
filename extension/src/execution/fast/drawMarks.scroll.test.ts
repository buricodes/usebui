import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import { clearDrawnMarks, drawMark } from './drawMarks'

const found = vi.hoisted(() => ({ element: null as HTMLElement | null }))

vi.mock('./stepTarget', () => ({
  targetOf: () => ({ element: found.element, point: { x: 10, y: 10 }, ref: '#4' }),
}))
vi.mock('@/annotation/handFont', () => ({ loadHandFont: async () => undefined }))
vi.mock('@/annotation/ink', () => ({ inkFor: () => ({ colour: '#f00', busy: false, halo: '' }) }))
vi.mock('@/lib/timing', () => ({ wait: async () => undefined }))

const draw = (fields: Partial<ActStep>): ActStep => ({ index: 0, kind: 'draw', ...fields })

function elementAt(top: number): { element: HTMLElement; scroll: ReturnType<typeof vi.fn> } {
  const element = document.createElement('p')
  element.textContent = 'Pricing'
  document.body.append(element)
  element.getBoundingClientRect = () => new DOMRect(20, top, 200, 40)
  const scroll = vi.fn()
  element.scrollIntoView = scroll
  return { element, scroll }
}

afterEach(() => {
  clearDrawnMarks()
  document.body.innerHTML = ''
})

describe('drawMark scrolling', () => {
  it('scrolls a mark below the fold into view before drawing it', async () => {
    const { element, scroll } = elementAt(window.innerHeight + 300)
    found.element = element
    const result = await drawMark(draw({ text: 'box', ref: '#4' }), undefined)
    expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
    expect(result).toBe('ok, drew a box, after scrolling it into view')
  })

  it('leaves a tall section alone when part of it is already in view', async () => {
    const { element, scroll } = elementAt(-200)
    element.getBoundingClientRect = () => new DOMRect(20, -200, 200, window.innerHeight * 2)
    found.element = element
    expect(await drawMark(draw({ text: 'box', ref: '#4' }), undefined)).toBe('ok, drew a box')
    expect(scroll).not.toHaveBeenCalled()
  })

  it('leaves the page alone when the mark is already on screen', async () => {
    const { element, scroll } = elementAt(100)
    found.element = element
    expect(await drawMark(draw({ text: 'underline', ref: '#4' }), undefined)).toBe(
      'ok, drew a underline',
    )
    expect(scroll).not.toHaveBeenCalled()
  })
})
