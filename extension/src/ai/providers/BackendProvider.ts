import { pushDebugLogs } from '@/lib/debugLog'
import { getAuthHeaders } from '@/background/clerkAuth'
import { formatBrowserContext } from '@/browser/context/formatForPrompt'
import type { BrowserContext } from '@/types/browserContext'

import { parseBuiAction } from '../actionSchema'
import type { AIProvider } from '../AIProvider'
import { formatLastInteraction, formatPlan } from '@/ai/promptContext'
import type { LastInteraction } from '@/session/lastInteraction'

const AVAILABILITY_CACHE_TTL_MS = 5000

const availabilityCache = new Map<string, { result: boolean; checkedAt: number }>()

const RAW_LOG_MAX_CHARS = 500

function truncateForLog(text: string): string {
  return text.length > RAW_LOG_MAX_CHARS ? `${text.slice(0, RAW_LOG_MAX_CHARS)}…` : text
}

function repairUnescapedQuotes(jsonLike: string): string {
  let result = ''
  let inString = false

  for (let i = 0; i < jsonLike.length; i++) {
    const char = jsonLike[i]

    if (char === '\\' && inString) {
      result += char + (jsonLike[i + 1] ?? '')
      i += 1
      continue
    }

    if (char !== '"') {
      result += char
      continue
    }

    if (!inString) {
      inString = true
      result += char
      continue
    }

    let next = i + 1
    while (next < jsonLike.length && /\s/.test(jsonLike[next] ?? '')) next += 1
    const nextChar = jsonLike[next]
    const isRealEnd = nextChar === undefined || ',:}]'.includes(nextChar)

    if (isRealEnd) {
      inString = false
      result += char
    } else {
      result += '\\"'
    }
  }

  return result
}

function extractJson(raw: string): unknown {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end === -1 || end < start) return null

  const candidate = raw.slice(start, end + 1)
  try {
    return JSON.parse(candidate)
  } catch {
    try {
      return JSON.parse(repairUnescapedQuotes(candidate))
    } catch {
      return null
    }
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

  async function complete(message: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(await getAuthHeaders()),
    }

    const response = await fetch(`${baseUrl}/api/v1/complete`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ provider, message }),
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
    const raw = await complete(prompt)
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

  return { getName: () => provider, isAvailable, resolveAction }
}
