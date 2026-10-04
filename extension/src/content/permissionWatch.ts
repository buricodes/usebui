import { PERMISSION_REQUEST_EVENT } from '@/const/permissionPrompts'
import type { WatchedPermission } from '@/const/permissionPrompts'

type PermissionsFor = (args: unknown[]) => WatchedPermission[]

function announceIfAsking(permission: WatchedPermission) {
  navigator.permissions
    .query({ name: permission as PermissionName })
    .then((status) => {
      if (status.state !== 'prompt') return
      window.dispatchEvent(new CustomEvent(PERMISSION_REQUEST_EVENT, { detail: permission }))
    })
    .catch(() => undefined)
}

function watch(owner: object | undefined, key: string, permissionsFor: PermissionsFor) {
  const target = owner as Record<string, unknown> | undefined
  const original = target?.[key]
  if (!target || typeof original !== 'function') return
  target[key] = function (this: unknown, ...args: unknown[]) {
    permissionsFor(args).forEach(announceIfAsking)
    return original.apply(this, args)
  }
}

function mediaPermissions(args: unknown[]): WatchedPermission[] {
  const constraints = (args[0] ?? {}) as MediaStreamConstraints
  const wanted: WatchedPermission[] = []
  if (constraints.audio) wanted.push('microphone')
  if (constraints.video) wanted.push('camera')
  return wanted
}

watch(navigator.clipboard, 'readText', () => ['clipboard-read'])
watch(navigator.clipboard, 'read', () => ['clipboard-read'])
watch(navigator.mediaDevices, 'getUserMedia', mediaPermissions)
watch(navigator.geolocation, 'getCurrentPosition', () => ['geolocation'])
watch(navigator.geolocation, 'watchPosition', () => ['geolocation'])
if (typeof Notification !== 'undefined') {
  watch(Notification, 'requestPermission', () => ['notifications'])
}
