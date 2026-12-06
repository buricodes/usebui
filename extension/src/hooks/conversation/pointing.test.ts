import { describe, expect, it, vi } from 'vitest'

import { refForElement } from '@/browser/context/domTree'

import { pointAtRefs } from './pointing'

describe('pointAtRefs', () => {
  it('glides the cursor to the centre of the first element it can find', async () => {
    document.body.innerHTML = '<button id="b">Offer</button>'
    const button = document.getElementById('b')!
    button.getBoundingClientRect = () =>
      ({ left: 100, top: 200, right: 140, bottom: 220, width: 40, height: 20 }) as DOMRect
    const trace = vi.fn()
    await pointAtRefs(['#999999', refForElement(button)], trace)
    expect(trace).toHaveBeenCalledWith([{ x: 120, y: 210 }], expect.any(Number))
  })

  it('does nothing when no ref resolves', async () => {
    const trace = vi.fn()
    await pointAtRefs(['#999998'], trace)
    expect(trace).not.toHaveBeenCalled()
  })
})
