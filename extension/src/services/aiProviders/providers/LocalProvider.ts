import { resolveLocalAction } from '@/services/buiAi'

import type { AIProvider } from '../AIProvider'

export function createLocalProvider(): AIProvider {
  return {
    getName: () => 'local',
    isAvailable: async () => true,
    resolveAction: (message) => resolveLocalAction(message),
    resolveCorrection: async () => null,
  }
}
