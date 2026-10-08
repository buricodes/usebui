import { describe, expect, it } from 'vitest'

import type { DiscoveryUpdate } from '@/types/discovery'

import { describeDiscoveryForMemory } from './discoveryMemory'

const page = {
  url: 'https://example.com/team/mobile-app',
  title: 'team/mobile-app',
  confidence: 0.8,
  trail: ['Home', 'Team', 'mobile-app'],
}

function update(fields: Partial<DiscoveryUpdate>): DiscoveryUpdate {
  return { status: 'found', alternatives: [], pagesVisited: 12, ...fields } as DiscoveryUpdate
}

describe('describeDiscoveryForMemory', () => {
  it('records a found page with its address and route', () => {
    expect(describeDiscoveryForMemory(update({ result: page }))).toBe(
      '[Deep Discovery found "team/mobile-app" (https://example.com/team/mobile-app), reached via Home > Team > mobile-app. The user is not there yet.]',
    )
  })

  it('records the closest page when nothing matched', () => {
    expect(
      describeDiscoveryForMemory(update({ status: 'not-found', alternatives: [page] })),
    ).toContain(
      'The closest page offered was "team/mobile-app" (https://example.com/team/mobile-app)',
    )
  })

  it('records nothing while still exploring', () => {
    expect(describeDiscoveryForMemory(update({ status: 'exploring' }))).toBeNull()
  })
})
