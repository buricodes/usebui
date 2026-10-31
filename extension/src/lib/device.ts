import {
  DeviceChromeOS,
  DeviceLinux,
  DeviceMac,
  DeviceWindows,
  type Device,
} from '@/types/api/models.generated'

const DEVICE_PATTERNS: [RegExp, Device][] = [
  [/CrOS/, DeviceChromeOS],
  [/Mac/, DeviceMac],
  [/Windows/, DeviceWindows],
  [/Linux/, DeviceLinux],
]

export function deviceOf(userAgent: string): Device | undefined {
  return DEVICE_PATTERNS.find(([pattern]) => pattern.test(userAgent))?.[1]
}

export const IS_BRAVE = 'brave' in navigator

export const KEEP_MIC_SETTING = IS_BRAVE
  ? 'set "Remember my decision" to "Forever"'
  : 'choose "Allow while visiting the site"'
