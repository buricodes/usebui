import { afterEach, describe, expect, it } from 'vitest'

import { pointerFromChildFrame } from './framePointer'

function frameAt(left: number, top: number): HTMLIFrameElement {
  const frame = document.createElement('iframe')
  frame.style.border = '0'
  document.body.appendChild(frame)
  frame.getBoundingClientRect = () => new DOMRect(left, top, 400, 300)
  return frame
}

function messageFrom(frame: HTMLIFrameElement | null, data: unknown): MessageEvent {
  return new MessageEvent('message', { data, source: frame?.contentWindow ?? null })
}

afterEach(() => document.body.replaceChildren())

describe('pointerFromChildFrame', () => {
  it('moves a pointer from a child frame into this page', () => {
    const frame = frameAt(120, 80)
    const event = messageFrom(frame, {
      type: 'bui-frame-pointer',
      pointer: { kind: 'move', x: 10, y: 20 },
    })
    expect(pointerFromChildFrame(event)).toEqual({ kind: 'move', x: 130, y: 100 })
  })

  it('passes a leave through', () => {
    const frame = frameAt(0, 0)
    const event = messageFrom(frame, { type: 'bui-frame-pointer', pointer: { kind: 'leave' } })
    expect(pointerFromChildFrame(event)).toEqual({ kind: 'leave' })
  })

  it('ignores messages that are not from a child frame', () => {
    frameAt(0, 0)
    const event = messageFrom(null, {
      type: 'bui-frame-pointer',
      pointer: { kind: 'move', x: 1, y: 1 },
    })
    expect(pointerFromChildFrame(event)).toBeNull()
  })

  it('ignores other messages', () => {
    const frame = frameAt(0, 0)
    expect(pointerFromChildFrame(messageFrom(frame, { type: 'other' }))).toBeNull()
    expect(pointerFromChildFrame(messageFrom(frame, 'hello'))).toBeNull()
  })
})
