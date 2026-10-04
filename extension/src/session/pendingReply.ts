import { isExpired } from '@/session/doingTask'

export type StoredPendingReply = {
  unspokenText: string
  pageTitle: string
  hostname: string
  updatedAt: number
}

export function isPendingReplyExpired(pending: StoredPendingReply): boolean {
  return isExpired(pending.updatedAt)
}
