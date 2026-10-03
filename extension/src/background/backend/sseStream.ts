export type SseEvent = { event: string; data: unknown }

function parseSseBlock(block: string): SseEvent | null {
  let eventName = 'message'
  const dataLines: string[] = []

  for (const rawLine of block.split('\n')) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
    if (line === '' || line.startsWith(':')) continue
    if (line.startsWith('event:')) {
      eventName = line.slice('event:'.length).trimStart()
    } else if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).replace(/^ /, ''))
    }
  }

  if (dataLines.length === 0) return null

  const rawData = dataLines.join('\n')
  try {
    return { event: eventName, data: JSON.parse(rawData) }
  } catch {
    return { event: '__malformed__', data: rawData }
  }
}

export async function* iterateSseEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<SseEvent, void, void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let blockEnd = buffer.indexOf('\n\n')
      while (blockEnd !== -1) {
        const rawBlock = buffer.slice(0, blockEnd)
        buffer = buffer.slice(blockEnd + 2)
        const parsed = parseSseBlock(rawBlock)
        if (parsed) yield parsed
        blockEnd = buffer.indexOf('\n\n')
      }
    }

    buffer += decoder.decode()
    const trailing = parseSseBlock(buffer)
    if (trailing) yield trailing
  } finally {
    reader.releaseLock()
  }
}
