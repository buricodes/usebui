import { describe, expect, it } from 'vitest'

import { debuggerCommands } from './commands'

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
})
