import { describe, expect, it } from 'vitest'

import { debuggerCommands, dragMoves, dragStart, release } from './commands'

describe('debuggerCommands', () => {
  it('selects all with Cmd on a Mac and Ctrl elsewhere', () => {
    const [down, up] = debuggerCommands({ kind: 'selectAll' }, true)
    expect(down).toMatchObject({
      method: 'Input.dispatchKeyEvent',
      params: { type: 'rawKeyDown', modifiers: 4, commands: ['selectAll'] },
    })
    expect(up?.params.type).toBe('keyUp')
    expect(debuggerCommands({ kind: 'selectAll' }, false)[0]?.params.modifiers).toBe(2)
  })

  it('inserts text in one command', () => {
    expect(debuggerCommands({ kind: 'insertText', text: 'hi' }, true)).toEqual([
      { method: 'Input.insertText', params: { text: 'hi' } },
    ])
  })

  it('drags by pressing, moving in steps and releasing at the end point', () => {
    const commands = debuggerCommands(
      { kind: 'drag', from: { x: 0, y: 10 }, to: { x: 120, y: 10 } },
      true,
    )
    const types = commands.map((command) => command.params.type)
    expect(types[0]).toBe('mouseMoved')
    expect(types[1]).toBe('mousePressed')
    expect(types.at(-1)).toBe('mouseReleased')
    expect(commands.at(-1)?.params).toMatchObject({ x: 120, y: 10, buttons: 0 })
    expect(commands.at(-2)?.params).toMatchObject({ x: 120, y: 10, buttons: 1 })
  })

  it('clicks with a move, a left press and a release at one point', () => {
    const commands = debuggerCommands({ kind: 'click', point: { x: 40, y: 60 } }, true)
    expect(commands.map((command) => command.params.type)).toEqual([
      'mouseMoved',
      'mousePressed',
      'mouseReleased',
    ])
    expect(commands[1]?.params).toMatchObject({ x: 40, y: 60, button: 'left', clickCount: 1 })
  })

  it('presses Enter with text so it submits, and arrows as raw keys', () => {
    const [down, up] = debuggerCommands({ kind: 'key', key: 'Enter' }, true)
    expect(down?.params).toMatchObject({ type: 'keyDown', text: '\r', windowsVirtualKeyCode: 13 })
    expect(up?.params.type).toBe('keyUp')
    expect(debuggerCommands({ kind: 'key', key: 'ArrowDown' }, true)[0]?.params.type).toBe(
      'rawKeyDown',
    )
    expect(debuggerCommands({ kind: 'key', key: 'F13' }, true)).toEqual([])
  })
})

describe('debuggerCommands for fast mode', () => {
  it('double clicks with rising click counts and right clicks with the right button', () => {
    const double = debuggerCommands({ kind: 'click', point: { x: 1, y: 2 }, count: 2 }, true)
    expect(double.map((command) => command.params.clickCount)).toEqual([1, 1, 1, 2, 2])
    const right = debuggerCommands({ kind: 'click', point: { x: 1, y: 2 }, button: 'right' }, true)
    expect(right[1]?.params).toMatchObject({ type: 'mousePressed', button: 'right', buttons: 2 })
  })

  it('holds modifiers around a combo key', () => {
    const commands = debuggerCommands({ kind: 'key', key: 'Control+Shift+K' }, false)
    expect(commands.map((command) => `${command.params.type} ${command.params.key}`)).toEqual([
      'rawKeyDown Control',
      'rawKeyDown Shift',
      'rawKeyDown k',
      'keyUp k',
      'keyUp Shift',
      'keyUp Control',
    ])
    expect(commands[2]?.params.modifiers).toBe(10)
  })

  it('adds the editing command for Cmd shortcuts on a Mac only', () => {
    expect(debuggerCommands({ kind: 'key', key: 'Meta+A' }, true)[1]?.params.commands).toEqual([
      'selectAll',
    ])
    expect(debuggerCommands({ kind: 'key', key: 'Meta+A' }, false)[1]?.params.commands).toBe(
      undefined,
    )
  })

  it('hovers with a single move', () => {
    expect(debuggerCommands({ kind: 'move', point: { x: 5, y: 6 } }, true)).toEqual([
      expect.objectContaining({
        params: expect.objectContaining({ type: 'mouseMoved', buttons: 0 }),
      }),
    ])
  })

  it('drags with paced moves while the button is held', () => {
    const from = { x: 0, y: 0 }
    const to = { x: 150, y: 0 }
    const commands = [...dragStart(from), ...dragMoves(from, to), release(to)]
    const moves = commands.filter((command) => command.params.type === 'mouseMoved')
    expect(moves).toHaveLength(16)
    expect(commands.filter((command) => command.method === 'bui.wait')).toHaveLength(15)
    expect(commands.at(-1)?.params).toMatchObject({ type: 'mouseReleased', x: 150 })
  })
})
