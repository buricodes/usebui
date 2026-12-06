import { useEffect, useRef } from 'react'

import { PERMISSION_REQUEST_EVENT, WATCHED_PERMISSIONS } from '@/const/permissionPrompts'
import type { WatchedPermission } from '@/const/permissionPrompts'
import { narratePermissionPrompt } from '@/narration/narratePermission'

const REPEAT_AFTER_MS = 30_000

function isWatched(value: unknown): value is WatchedPermission {
  return (WATCHED_PERMISSIONS as readonly unknown[]).includes(value)
}

export function createPermissionAnnouncer(announce: (line: string) => void, now = Date.now) {
  const lastSaid = new Map<WatchedPermission, number>()
  return (permission: unknown) => {
    if (!isWatched(permission)) return
    const at = now()
    if (at - (lastSaid.get(permission) ?? -REPEAT_AFTER_MS) < REPEAT_AFTER_MS) return
    lastSaid.set(permission, at)
    announce(narratePermissionPrompt(permission))
  }
}

export function usePermissionPrompts(announce: (line: string) => void) {
  const announceRef = useRef(announce)

  useEffect(() => {
    announceRef.current = announce
  })

  useEffect(() => {
    const announcer = createPermissionAnnouncer((line) => announceRef.current(line))
    const onRequest = (event: Event) => announcer((event as CustomEvent<unknown>).detail)
    window.addEventListener(PERMISSION_REQUEST_EVENT, onRequest)
    return () => window.removeEventListener(PERMISSION_REQUEST_EVENT, onRequest)
  }, [])
}
