import type { BuiAction } from '@/ai/buiAction'
import type { ObservationEvent } from '@/observation'
import type { ContextVerification } from '@/types/browserContext'

export type LastInteraction = {
  userRequest: string
  action: BuiAction
  verification: ContextVerification
  events: ObservationEvent[]
}
