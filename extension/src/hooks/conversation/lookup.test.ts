import { describe, expect, it, vi } from 'vitest'

import type { DiscoveryCandidate, DiscoveryUpdate } from '@/types/discovery'

import { lookupFollowUp, lookupPlan } from './lookup'

vi.mock('@/services/research/researchClient', () => ({
  readPagesInBackground: async (urls: string[]) =>
    urls.map((url) => ({ url, title: url, text: 'page text' })),
}))

const page = (url: string): DiscoveryCandidate => ({ url, title: url, confidence: 0.9, trail: [] })

function update(fields: Partial<DiscoveryUpdate>): DiscoveryUpdate {
  return { status: 'not-found', alternatives: [], ...fields } as DiscoveryUpdate
}

describe('lookupPlan', () => {
  it('reads the page that was found', () => {
    expect(lookupPlan(update({ status: 'found', result: page('/download') }))).toEqual({
      urls: ['/download'],
      notOnSite: false,
    })
  })

  it('reads both pages when two look right', () => {
    const plan = lookupPlan(
      update({ status: 'ambiguous', result: page('/a'), alternatives: [page('/b')] }),
    )
    expect(plan).toEqual({ urls: ['/a', '/b'], notOnSite: false })
  })

  it('still reads the closest page when nothing was found, and looks further afield', () => {
    expect(lookupPlan(update({ alternatives: [page('/closest')] }))).toEqual({
      urls: ['/closest'],
      notOnSite: true,
    })
    expect(lookupPlan(update({ status: 'failed' }))).toEqual({ urls: [], notOnSite: true })
  })
})

describe('lookupFollowUp', () => {
  it('asks for a web search alongside the site page', async () => {
    const followUp = await lookupFollowUp(
      'is it 64 bit',
      update({ status: 'found', result: page('/dl') }),
    )
    expect(followUp).toMatchObject({ question: 'is it 64 bit', kind: 'lookup' })
    expect(followUp.notOnSite).toBeUndefined()
  })

  it('marks it as not on the site when nothing was found', async () => {
    expect(await lookupFollowUp('is it 64 bit', update({}))).toMatchObject({ notOnSite: true })
  })

  it('stays a plain task answer without a web search after a failed rescue', async () => {
    const followUp = await lookupFollowUp('say the total', update({}), false)
    expect(followUp).toEqual({ question: 'say the total', pages: [] })
  })
})
