import { describe, expect, it } from 'vitest'

import { MAX_CHAT_LINES, todaysLines, withLine } from './chatLines'
import type { ChatLine } from './chatLines'

const line = (role: ChatLine['role'], text: string, id = text): ChatLine => ({
  id,
  role,
  text,
  at: 1,
})

describe('withLine', () => {
  it('adds a trimmed line and skips empty ones', () => {
    const lines = withLine([], line('user', '  find the price  '))
    expect(lines.map((entry) => entry.text)).toEqual(['find the price'])
    expect(withLine(lines, line('bui', '   '))).toBe(lines)
  })

  it('skips the same line said twice in a row', () => {
    const lines = withLine([], line('bui', 'On it.'))
    expect(withLine(lines, line('bui', 'On it.', 'again'))).toBe(lines)
    expect(withLine(lines, line('user', 'On it.'))).toHaveLength(2)
  })

  it('keeps only the newest lines', () => {
    let lines: ChatLine[] = []
    for (let index = 0; index < MAX_CHAT_LINES + 5; index++) {
      lines = withLine(lines, line(index % 2 ? 'bui' : 'user', `line ${index}`))
    }
    expect(lines).toHaveLength(MAX_CHAT_LINES)
    expect(lines.at(-1)?.text).toBe(`line ${MAX_CHAT_LINES + 4}`)
  })
})

describe('todaysLines', () => {
  it('keeps only lines said today', () => {
    const now = new Date(2026, 10, 24, 9).getTime()
    const today = { ...line('user', 'hi'), at: new Date(2026, 10, 24, 8).getTime() }
    const yesterday = { ...line('bui', 'old'), at: new Date(2026, 10, 23, 23).getTime() }
    expect(todaysLines([yesterday, today], now)).toEqual([today])
  })
})
