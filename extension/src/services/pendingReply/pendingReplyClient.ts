import { notify, trySend } from '@/messaging'
import type { PendingReply } from '@/session/pendingReply'

import { BUI_LOAD_PENDING_REPLY_MESSAGE, BUI_SAVE_PENDING_REPLY_MESSAGE } from './protocol'

export function savePendingReply(pending: PendingReply): void {
  notify({ type: BUI_SAVE_PENDING_REPLY_MESSAGE, pending })
}

export async function loadPendingReply(): Promise<PendingReply | null> {
  return (await trySend({ type: BUI_LOAD_PENDING_REPLY_MESSAGE })) ?? null
}
