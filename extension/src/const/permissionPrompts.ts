export const PERMISSION_REQUEST_EVENT = 'bui:permission-request'

export const WATCHED_PERMISSIONS = [
  'clipboard-read',
  'microphone',
  'camera',
  'notifications',
  'geolocation',
] as const

export type WatchedPermission = (typeof WATCHED_PERMISSIONS)[number]
