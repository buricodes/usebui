import { pushDebugLogs } from '@/lib/debugLog'
import { formatBrowserContext } from '@/browser/context/formatForPrompt'
import type { BrowserContext } from '@/types/browserContext'

import { ACTION_RESPONSE_SCHEMA, ACTION_SYSTEM_INSTRUCTION, parseBuiAction } from '../actionSchema'
import type { AIProvider } from '../AIProvider'
import {
  CORRECTION_RESPONSE_SCHEMA,
  CORRECTION_SYSTEM_INSTRUCTION,
  parseCorrection,
} from '../correctionSchema'
import { formatLastInteraction, formatPlan } from '@/ai/promptContext'
import type { LastInteraction } from '@/session/lastInteraction'

const AVAILABILITY_CACHE_TTL_MS = 5000

const availabilityCache = new Map<string, { result: boolean; checkedAt: number }>()

const RAW_LOG_MAX_CHARS = 500

function truncateForLog(text: string): string {
  return text.length > RAW_LOG_MAX_CHARS ? `${text.slice(0, RAW_LOG_MAX_CHARS)}…` : text
}

function extractJson(raw: string): unknown {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end === -1 || end < start) return null
  try {
    return JSON.parse(raw.slice(start, end + 1))
  } catch {
    return null
  }
}

export function createBackendProvider(baseUrl: string, provider: string): AIProvider {
  async function isAvailable(): Promise<boolean> {
    const cached = availabilityCache.get(provider)
    if (cached && Date.now() - cached.checkedAt < AVAILABILITY_CACHE_TTL_MS) return cached.result

    try {
      const response = await fetch(`${baseUrl}/api/v1/availability?provider=${provider}`)
      if (!response.ok) {
        pushDebugLogs([`[${provider}] availability check failed: HTTP ${response.status}`])
        availabilityCache.set(provider, { result: false, checkedAt: Date.now() })
        return false
      }

      const envelope = await response.json()
      const result = Boolean(envelope?.data?.available)
      availabilityCache.set(provider, { result, checkedAt: Date.now() })
      return result
    } catch (error) {
      pushDebugLogs([
        `[${provider}] availability check failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      availabilityCache.set(provider, { result: false, checkedAt: Date.now() })
      return false
    }
  }

  async function complete(systemInstruction: string, message: string, format: object) {
    const response = await fetch(`${baseUrl}/api/v1/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider, systemInstruction, message, format }),
    })
    if (!response.ok) throw new Error(`backend request failed with ${response.status}`)

    const envelope = await response.json()
    return typeof envelope?.data?.content === 'string' ? envelope.data.content : null
  }

  async function resolveAction(
    message: string,
    context: BrowserContext,
    lastInteraction?: LastInteraction,
    plan?: string[],
  ) {
    const previousSection = lastInteraction ? `${formatLastInteraction(lastInteraction)}\n\n` : ''
    const planSection = plan && plan.length > 0 ? `${formatPlan(plan)}\n\n` : ''
    const prompt = `${previousSection}${planSection}${formatBrowserContext(context)}\n\nUser message: ${message}`
    const raw = await complete(ACTION_SYSTEM_INSTRUCTION, prompt, ACTION_RESPONSE_SCHEMA)
    if (!raw) {
      pushDebugLogs([`[${provider}] resolveAction: no content returned`])
      return null
    }
    const resolved = parseBuiAction(extractJson(raw))
    if (!resolved) {
      pushDebugLogs([
        `[${provider}] resolveAction: failed to parse response: ${truncateForLog(raw)}`,
      ])
    }
    return resolved
  }

  async function resolveCorrection(text: string) {
    const raw = await complete(CORRECTION_SYSTEM_INSTRUCTION, text, CORRECTION_RESPONSE_SCHEMA)
    if (!raw) {
      pushDebugLogs([`[${provider}] resolveCorrection: no content returned`])
      return null
    }
    // parseCorrection legitimately returns null when there's nothing worth fixing, not just on
    // a malformed response, so unlike resolveAction this isn't logged as a failure.
    return parseCorrection(extractJson(raw), text)
  }

  return { getName: () => provider, isAvailable, resolveAction, resolveCorrection }
}
