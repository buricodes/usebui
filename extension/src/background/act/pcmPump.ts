import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import type { StreamPart } from '@/execution/fast/sayQueue'

export function pumpPcm(
  body: ReadableStream<Uint8Array>,
  sampleRate: number,
  onPart: (part: StreamPart) => void,
): { first: Promise<void>; done: Promise<void> } {
  let markFirst = () => {}
  const first = new Promise<void>((resolve) => (markFirst = resolve))
  const reader = body.getReader()
  let carry: Uint8Array = new Uint8Array(0)

  function send(bytes: Uint8Array) {
    const joined = new Uint8Array(carry.length + bytes.length)
    joined.set(carry)
    joined.set(bytes, carry.length)
    const whole = joined.length & ~1
    carry = joined.slice(whole)
    if (whole === 0) return
    onPart({ b64: arrayBufferToBase64(joined.slice(0, whole).buffer), sampleRate, last: false })
    markFirst()
  }

  async function pump() {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      if (value) send(value)
    }
  }

  async function read() {
    await pump().catch(() => undefined)
    onPart({ b64: '', sampleRate, last: true })
    markFirst()
  }

  return { first, done: read() }
}
