export type ChatRole = 'user' | 'bui'

export type ChatLine = { id: string; role: ChatRole; text: string; at: number }

export const MAX_CHAT_LINES = 200

export function withLine(lines: ChatLine[], line: ChatLine): ChatLine[] {
  const text = line.text.trim()
  if (!text) return lines
  const last = lines.at(-1)
  if (last?.role === line.role && last.text === text) return lines
  return [...lines, { ...line, text }].slice(-MAX_CHAT_LINES)
}

export function todaysLines(lines: ChatLine[], now: number): ChatLine[] {
  const today = new Date(now).toDateString()
  return lines.filter((line) => new Date(line.at).toDateString() === today)
}
