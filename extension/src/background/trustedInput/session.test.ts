import { beforeEach, describe, expect, it, vi } from 'vitest'

import { holdDebugger, releaseDebugger, runTrustedInput } from './session'

const sent: string[] = []
const detached = vi.fn(async () => undefined)
let attach: () => Promise<void>

beforeEach(() => {
  sent.length = 0
  detached.mockClear()
  attach = async () => undefined
  vi.stubGlobal('chrome', {
    debugger: {
      attach: () => attach(),
      detach: detached,
      sendCommand: async (_target: unknown, method: string) => {
        sent.push(method)
      },
      onDetach: { addListener: () => undefined },
    },
  })
})

describe('runTrustedInput', () => {
  it('sends the steps and always detaches', async () => {
    expect(await runTrustedInput(1, [{ kind: 'insertText', text: 'hi' }])).toBe('done')
    expect(sent).toEqual(['Input.insertText'])
    expect(detached).toHaveBeenCalledTimes(1)
  })

  it('reports another extension on the page as blocked', async () => {
    attach = async () => {
      throw new Error('Cannot access a chrome-extension:// URL of different extension')
    }
    expect(await runTrustedInput(1, [{ kind: 'selectAll' }])).toBe('blocked')
    expect(sent).toEqual([])
  })

  it('reports any other refusal as unavailable', async () => {
    attach = async () => {
      throw new Error('Cannot attach to this target')
    }
    expect(await runTrustedInput(1, [{ kind: 'selectAll' }])).toBe('unavailable')
  })

  it('keeps one attachment while held and detaches once on release', async () => {
    const attached = vi.fn(async () => undefined)
    attach = attached
    expect(await holdDebugger(2)).toBe(true)
    await runTrustedInput(2, [{ kind: 'click', point: { x: 1, y: 2 } }])
    await runTrustedInput(2, [{ kind: 'key', key: 'Enter' }])
    expect(attached).toHaveBeenCalledTimes(1)
    expect(detached).not.toHaveBeenCalled()
    await releaseDebugger(2)
    await releaseDebugger(2)
    expect(detached).toHaveBeenCalledTimes(1)
  })
})
