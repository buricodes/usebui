import { describe, expect, it } from 'vitest'

import { createPermissionAnnouncer } from './usePermissionPrompts'

describe('createPermissionAnnouncer', () => {
  it('says one guiding line per permission, and not again within 30 seconds', () => {
    let clock = 0
    const said: string[] = []
    const announce = createPermissionAnnouncer(
      (line) => said.push(line),
      () => clock,
    )
    announce('clipboard-read')
    announce('clipboard-read')
    expect(said).toHaveLength(1)
    expect(said[0]).toMatch(/clipboard/)
    clock = 31_000
    announce('clipboard-read')
    announce('microphone')
    expect(said).toHaveLength(3)
    expect(said[2]).toMatch(/microphone/)
  })

  it('ignores anything that is not a watched permission', () => {
    const said: string[] = []
    const announce = createPermissionAnnouncer((line) => said.push(line))
    announce('midi')
    announce(undefined)
    expect(said).toEqual([])
  })
})
