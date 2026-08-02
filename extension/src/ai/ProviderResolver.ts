import { OFFLINE_REPLY } from '@/const/ai'
import type { BuiAction } from '@/ai/buiAction'
import type { BrowserContext } from '@/types/browserContext'

import type { AIProvider } from './AIProvider'
import type { AiConfig } from './config'
import type { LastInteraction } from '@/session/lastInteraction'
import { createBackendProvider } from './providers/BackendProvider'

const BACKEND_PROVIDERS = ['claude-cli', 'ollama']

export function createProviders(config: AiConfig): AIProvider[] {
  const { backendUrl } = config
  if (!backendUrl) return []
  return BACKEND_PROVIDERS.map((name) => createBackendProvider(backendUrl, name))
}

export type ActionResolution = { action: BuiAction; plan?: string[]; logs: string[] }

export async function resolveAction(
  message: string,
  context: BrowserContext,
  lastInteraction: LastInteraction | undefined,
  plan: string[] | undefined,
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
      const resolved = await provider.resolveAction(message, context, lastInteraction, plan)
      logs.push(`[${name}] responded in ${Date.now() - startedAt}ms`)
      if (resolved) return { action: resolved.action, plan: resolved.plan, logs }
      logs.push(`[${name}] returned no action`)
    } catch (error) {
      logs.push(`[${name}] error: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return { action: { type: 'reply', text: OFFLINE_REPLY }, logs }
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
