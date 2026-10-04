import type { WatchedPermission } from '@/const/permissionPrompts'

import { oneOf } from './oneOf'

const PERMISSION_LINES: Record<WatchedPermission, () => string> = {
  'clipboard-read': () =>
    oneOf(
      "This site wants to read your clipboard. If that's fine with you, hit Allow in the little box by the address bar.",
      "Heads up, the site's asking to see your clipboard. Allow it up by the address bar if you're okay with that.",
    ),
  microphone: () =>
    "The site's asking to use your microphone. Click Allow up by the address bar if you're happy with that.",
  camera: () =>
    "The site wants your camera. If that's fine, hit Allow in the box by the address bar.",
  notifications: () =>
    'This site wants to send you notifications. Allow or Block, your call, the box is up by the address bar.',
  geolocation: () =>
    "The site's asking for your location. Allow it by the address bar if you're okay with that.",
}

export function narratePermissionPrompt(permission: WatchedPermission): string {
  return PERMISSION_LINES[permission]()
}
