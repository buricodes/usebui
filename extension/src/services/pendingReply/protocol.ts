import type { PendingReply } from '@/session/pendingReply'

export const BUI_SAVE_PENDING_REPLY_MESSAGE = 'bui/save-pending-reply'
export const BUI_LOAD_PENDING_REPLY_MESSAGE = 'bui/load-pending-reply'

export type SavePendingReplyRequest = {
  type: typeof BUI_SAVE_PENDING_REPLY_MESSAGE
  pending: PendingReply
}
export type LoadPendingReplyRequest = { type: typeof BUI_LOAD_PENDING_REPLY_MESSAGE }
