import { describe, expect, it, vi } from 'vitest'

import { createUserInputWatch } from './fastInput'

function watch(handsOn: boolean) {
  const takeOver = vi.fn()
  const onInput = createUserInputWatch({
    running: () => true,
    handsOn: () => handsOn,
    dispatching: () => false,
    takeOver,
    targetClicked: vi.fn(),
  })
  return { onInput, takeOver }
}

function trusted(event: Event): Event {
  Object.defineProperty(event, 'isTrusted', { value: true })
  return event
}

describe('createUserInputWatch', () => {
  it('never treats scrolling as taking over', () => {
    for (const handsOn of [false, true]) {
      const { onInput, takeOver } = watch(handsOn)
      onInput(trusted(new WheelEvent('wheel')))
      expect(takeOver).not.toHaveBeenCalled()
    }
  })

  it('lets the user click and type while Bui only explains', () => {
    const { onInput, takeOver } = watch(false)
    onInput(trusted(new PointerEvent('pointerdown')))
    onInput(trusted(new KeyboardEvent('keydown', { key: 'a' })))
    expect(takeOver).not.toHaveBeenCalled()
  })

  it('treats typing as taking over once Bui has clicked or typed', () => {
    const { onInput, takeOver } = watch(true)
    onInput(trusted(new KeyboardEvent('keydown', { key: 'a' })))
    expect(takeOver).toHaveBeenCalledOnce()
  })
})
