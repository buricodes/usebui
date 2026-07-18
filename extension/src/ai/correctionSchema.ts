export const CORRECTION_SYSTEM_INSTRUCTION = `You are a careful proofreader helping someone fix typos and grammar in a message they are about to send to someone else.
Given their current draft, return a corrected version that fixes spelling and grammar mistakes while preserving their tone, meaning, and casual style.
Do not rewrite or rephrase beyond fixing actual mistakes. Do not make it more formal.
If there is nothing worth fixing, return the text completely unchanged.

Respond with JSON only, matching this shape: {"corrected": "..."}`

export const CORRECTION_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    corrected: { type: 'string' },
  },
  required: ['corrected'],
}

export function parseCorrection(parsed: unknown, original: string): string | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { corrected } = parsed as Record<string, unknown>
  if (typeof corrected !== 'string') return null
  if (corrected.trim() === original.trim()) return null
  return corrected
}
