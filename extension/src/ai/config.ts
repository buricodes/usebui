import { CLAUDE_API_KEY, CLAUDE_MODEL, OLLAMA_BASE_URL, OLLAMA_MODEL } from '@/lib/env'

export type OllamaConfig = { baseUrl: string; model: string }
export type ClaudeConfig = { apiKey: string; model: string }

export type AiConfig = {
  ollama: OllamaConfig | null
  claude: ClaudeConfig | null
}

export function loadAiConfig(): AiConfig {
  return {
    ollama:
      OLLAMA_BASE_URL && OLLAMA_MODEL ? { baseUrl: OLLAMA_BASE_URL, model: OLLAMA_MODEL } : null,
    claude: CLAUDE_API_KEY && CLAUDE_MODEL ? { apiKey: CLAUDE_API_KEY, model: CLAUDE_MODEL } : null,
  }
}
