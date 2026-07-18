import type { BuiAction } from '@/ai/localCommands'
import { resolveLocalAction } from '@/ai/localCommands'
import type { BrowserContext } from '@/types/browserContext'

import type { AIProvider } from './AIProvider'
import type { AiConfig } from './config'
import type { LastInteraction } from '@/session/lastInteraction'
import { createLocalProvider } from './providers/LocalProvider'
import { createOllamaProvider } from './providers/OllamaProvider'

export function createProviders(config: AiConfig): AIProvider[] {
  const providers: AIProvider[] = []
  if (config.ollama) providers.push(createOllamaProvider(config.ollama))
  providers.push(createLocalProvider())
  return providers
}

export type ActionResolution = { action: BuiAction; logs: string[] }

export async function resolveAction(
  message: string,
  context: BrowserContext,
  lastInteraction: LastInteraction | undefined,
  providers: AIProvider[],
): Promise<ActionResolution> {
  const logs: string[] = []

  for (const provider of providers) {
    const name = provider.getName()
    const available = await provider.isAvailable()
    logs.push(`[${name}] available: ${available}`)
    if (!available) continue

    try {
      const startedAt = Date.now()
      const action = await provider.resolveAction(message, context, lastInteraction)
      logs.push(`[${name}] responded in ${Date.now() - startedAt}ms`)
      if (action) return { action, logs }
      logs.push(`[${name}] returned no action`)
    } catch (error) {
      logs.push(`[${name}] error: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return { action: await resolveLocalAction(message), logs }
}

export type CorrectionResolution = { correction: string | null; logs: string[] }

export async function resolveCorrection(
  text: string,
  providers: AIProvider[],
): Promise<CorrectionResolution> {
  const logs: string[] = []

  for (const provider of providers) {
    const name = provider.getName()
    const available = await provider.isAvailable()
    logs.push(`[${name}] available: ${available}`)
    if (!available) continue

    try {
      const startedAt = Date.now()
      const correction = await provider.resolveCorrection(text)
      logs.push(`[${name}] responded in ${Date.now() - startedAt}ms`)
      return { correction, logs }
    } catch (error) {
      logs.push(`[${name}] error: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return { correction: null, logs }
}
