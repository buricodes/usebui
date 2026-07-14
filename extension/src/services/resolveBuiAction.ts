import { requestAiAction } from './aiProviders/requestAiAction'
import { resolveLocalAction } from './buiAi'

export type { BuiAction } from './buiAi'

export async function resolveBuiAction(message: string) {
  const aiAction = await requestAiAction(message)
  return aiAction ?? (await resolveLocalAction(message))
}
