import type { BuiAction } from '@/ai/localCommands'
import type { ContextVerification } from '@/types/browserContext'

export type LastInteraction = {
  userRequest: string
  action: BuiAction
  verification: ContextVerification
}
