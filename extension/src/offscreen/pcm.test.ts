import { describe, expect, it } from 'vitest'

import { pcm16ToFloats } from './pcm'

describe('pcm16ToFloats', () => {
  it('reads little endian samples into the range -1 to 1 and drops a stray byte', () => {
    const bytes = new Uint8Array([0x00, 0x80, 0xff, 0x7f, 0x00, 0x00, 0x01]).buffer
    const samples = pcm16ToFloats(bytes)
    expect(samples.length).toBe(3)
    expect(samples[0]).toBe(-1)
    expect(samples[1]).toBeCloseTo(1, 4)
    expect(samples[2]).toBe(0)
  })
})
