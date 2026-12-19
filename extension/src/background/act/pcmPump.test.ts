import { describe, expect, it } from 'vitest'

import type { StreamPart } from '@/execution/fast/sayQueue'

import { pumpPcm } from './pcmPump'

function bodyOf(chunks: number[][], failAfter = false): ReadableStream<Uint8Array> {
  const left = [...chunks]
  return new ReadableStream({
    pull(controller) {
      const chunk = left.shift()
      if (chunk) return controller.enqueue(new Uint8Array(chunk))
      if (failAfter) controller.error(new Error('reset'))
      else controller.close()
    },
  })
}

const bytesOf = (part: StreamPart) => [...atob(part.b64)].map((c) => c.charCodeAt(0))

describe('pumpPcm', () => {
  it('sends whole samples, carries a split one over, and ends with an empty last part', async () => {
    const parts: StreamPart[] = []
    const pump = pumpPcm(
      bodyOf([
        [1, 2, 3],
        [4, 5, 6],
      ]),
      24000,
      (part) => parts.push(part),
    )
    await pump.first
    await pump.done
    expect(parts.map(bytesOf)).toEqual([[1, 2], [3, 4, 5, 6], []])
    expect(parts.map((part) => part.last)).toEqual([false, false, true])
    expect(parts[0]!.sampleRate).toBe(24000)
  })

  it('still ends a stream that broke off', async () => {
    const parts: StreamPart[] = []
    const pump = pumpPcm(bodyOf([[1, 2]], true), 16000, (part) => parts.push(part))
    await pump.done
    expect(parts.map((part) => part.last)).toEqual([false, true])
  })
})
