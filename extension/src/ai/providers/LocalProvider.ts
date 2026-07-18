import { resolveLocalAction } from '@/ai/localCommands'

import type { AIProvider } from '../AIProvider'

export function createLocalProvider(): AIProvider {
  return {
    getName: () => 'local',
    isAvailable: async () => true,
    resolveAction: (message: string) => resolveLocalAction(message),
    resolveCorrection: async () => null,
  }
}
