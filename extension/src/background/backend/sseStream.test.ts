import { describe, expect, it } from 'vitest'

import { iterateSseEvents } from './sseStream'
import type { SseEvent } from './sseStream'

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

async function collect(chunks: string[]): Promise<SseEvent[]> {
  const events: SseEvent[] = []
  for await (const event of iterateSseEvents(streamOf(chunks))) events.push(event)
  return events
}

describe('iterateSseEvents', () => {
  it('reads named events with JSON data', async () => {
    expect(await collect(['event: done\ndata: {"totalSentences":2}\n\n'])).toEqual([
      { event: 'done', data: { totalSentences: 2 } },
    ])
  })

  it('joins an event split across chunks', async () => {
    expect(
      await collect(['event: reply.sen', 'tence\ndata: {"index":0,', '"text":"Hi."}\n', '\n']),
    ).toEqual([{ event: 'reply.sentence', data: { index: 0, text: 'Hi.' } }])
  })

  it('handles CRLF line endings and comments', async () => {
    expect(await collect([': keep alive\r\nevent: done\r\ndata: {}\r\n\n'])).toEqual([
      { event: 'done', data: {} },
    ])
  })

  it('defaults the event name and joins multi line data', async () => {
    expect(await collect(['data: {"a":\ndata: 1}\n\n'])).toEqual([
      { event: 'message', data: { a: 1 } },
    ])
  })

  it('marks data that is not JSON instead of throwing', async () => {
    expect(await collect(['event: step\ndata: not json\n\n'])).toEqual([
      { event: '__malformed__', data: 'not json' },
    ])
  })

  it('reads a final event that has no blank line after it', async () => {
    expect(await collect(['event: done\ndata: {}'])).toEqual([{ event: 'done', data: {} }])
  })
})
