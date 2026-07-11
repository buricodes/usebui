import { resolveLocalAction } from './buiAi'
import { resolveWithGemini } from './geminiAi'

export type { BuiAction } from './buiAi'

export async function resolveBuiAction(message: string) {
  const aiAction = await resolveWithGemini(message)
  return aiAction ?? (await resolveLocalAction(message))
}
