import { isExpired } from '@/session/taskState'

export type PendingReply = {
  unspokenText: string
  pageTitle: string
  hostname: string
  updatedAt: number
}

export function isPendingReplyExpired(pending: PendingReply): boolean {
  return isExpired(pending.updatedAt)
}
