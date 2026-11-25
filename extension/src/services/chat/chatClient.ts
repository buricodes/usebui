import { trySend } from '@/messaging'
import type { ChatLine } from '@/session/chatLines'

import { BUI_CHAT_REQUEST_MESSAGE } from './protocol'

export async function requestChat(): Promise<ChatLine[]> {
  return (await trySend({ type: BUI_CHAT_REQUEST_MESSAGE })) ?? []
}
