import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionHandlers } from '@/browser/actions/actionHandlers'

import { runTabStep } from './tabStep'

vi.mock('@/services/trustedInput/trustedInputClient', () => ({
  sendTrustedInput: async () => 'unavailable',
}))

const actions: ActionHandlers = {
  onPointToElement: async () => true,
  onScrollToElement: async () => true,
  onClickElement: async () => true,
  onFillElement: async () => ({ found: true, valueConfirmed: true }),
}

function scrollDown() {
  const outcome = runTabStep(
    { index: 0, kind: 'scroll', dy: 600 },
    { actions, pointAt: async () => undefined, trace: () => undefined, trusted: false },
  )
  void vi.advanceTimersByTimeAsync(2000)
  return outcome
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('scroll on a canvas board', () => {
  it('turns the mouse wheel over the board when the page itself does not scroll', async () => {
    const board = document.createElement('canvas')
    document.body.append(board)
    document.elementsFromPoint = () => [board]
    const wheels: number[] = []
    board.addEventListener('wheel', (event) => wheels.push((event as WheelEvent).deltaY))

    expect(await scrollDown()).toMatch(/mouse wheel down/)
    expect(wheels).toEqual([600])
  })
})
