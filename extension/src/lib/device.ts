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
