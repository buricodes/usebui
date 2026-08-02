import { BUI_BACKEND_URL } from '@/lib/env'

export type AiConfig = {
  backendUrl: string | null
}

export function loadAiConfig(): AiConfig {
  return {
    backendUrl: BUI_BACKEND_URL || null,
  }
}
