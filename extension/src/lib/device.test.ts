import { describe, expect, it } from 'vitest'

import { deviceOf } from './device'

describe('deviceOf', () => {
  it('reads the device from the user agent', () => {
    expect(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe('mac')
    expect(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(deviceOf('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux')
    expect(deviceOf('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)')).toBe('chromeos')
  })

  it('leaves anything else unknown', () => {
    expect(deviceOf('SomethingElse/1.0')).toBeUndefined()
  })
})
