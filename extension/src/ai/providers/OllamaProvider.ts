import { formatBrowserContext } from '@/browser/context/formatForPrompt'
import type { BrowserContext } from '@/types/browserContext'

import { ACTION_RESPONSE_SCHEMA, ACTION_SYSTEM_INSTRUCTION, parseBuiAction } from '../actionSchema'
import type { AIProvider } from '../AIProvider'
import type { OllamaConfig } from '../config'
import {
  CORRECTION_RESPONSE_SCHEMA,
  CORRECTION_SYSTEM_INSTRUCTION,
  parseCorrection,
} from '../correctionSchema'
import { formatLastInteraction } from '@/ai/promptContext'
import type { LastInteraction } from '@/session/lastInteraction'

const AVAILABILITY_TIMEOUT_MS = 1500
const AVAILABILITY_CACHE_TTL_MS = 5000

let cachedAvailability: { result: boolean; checkedAt: number } | null = null

export function createOllamaProvider(config: OllamaConfig): AIProvider {
  async function isAvailable(): Promise<boolean> {
    if (cachedAvailability && Date.now() - cachedAvailability.checkedAt < AVAILABILITY_CACHE_TTL_MS) {
      return cachedAvailability.result
    }

    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), AVAILABILITY_TIMEOUT_MS)
      const response = await fetch(`${config.baseUrl}/api/tags`, { signal: controller.signal })
      clearTimeout(timer)
      cachedAvailability = { result: response.ok, checkedAt: Date.now() }
      return response.ok
    } catch {
      cachedAvailability = { result: false, checkedAt: Date.now() }
      return false
    }
  }

  async function chat(systemInstruction: string, message: string, format: object) {
    const response = await fetch(`${config.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: message },
        ],
        stream: false,
        think: false,
        format,
        options: { num_predict: 300 },
      }),
    })
    if (!response.ok) throw new Error(`Ollama request failed with ${response.status}`)

    const data = await response.json()
    const raw = data?.message?.content
    return typeof raw === 'string' ? raw : null
  }

  async function resolveAction(
    message: string,
    context: BrowserContext,
    lastInteraction?: LastInteraction,
  ) {
    const previousSection = lastInteraction ? `${formatLastInteraction(lastInteraction)}\n\n` : ''
    const prompt = `${previousSection}${formatBrowserContext(context)}\n\nUser message: ${message}`
    const raw = await chat(ACTION_SYSTEM_INSTRUCTION, prompt, ACTION_RESPONSE_SCHEMA)
    if (!raw) return null
    try {
      return parseBuiAction(JSON.parse(raw))
    } catch {
      return null
    }
  }

  async function resolveCorrection(text: string) {
    const raw = await chat(CORRECTION_SYSTEM_INSTRUCTION, text, CORRECTION_RESPONSE_SCHEMA)
    if (!raw) return null
    try {
      return parseCorrection(JSON.parse(raw), text)
    } catch {
      return null
    }
  }

  return { getName: () => 'ollama', isAvailable, resolveAction, resolveCorrection }
}
