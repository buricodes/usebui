import { describe, expect, it, vi } from 'vitest'

import type { DiscoveryCandidate, DiscoveryUpdate } from '@/types/discovery'

import { lookupFollowUp, lookupPlan, startDiscoverAction } from './lookup'
import type { TurnActionContext } from './turnSession'

vi.mock('@/services/research/researchClient', () => ({
  readPagesInBackground: async (urls: string[]) =>
    urls.map((url) => ({ url, title: url, text: 'page text' })),
}))

vi.mock('./turnMemory', () => ({ rememberDiscovery: async () => {} }))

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

describe('startDiscoverAction', () => {
  const turn = { transcript: 'take me to my library' } as TurnActionContext

  function run(isFollowUp: boolean, settled: DiscoveryUpdate) {
    const ask = vi.fn()
    const startDiscovery = vi.fn((_goal, _synonyms, start) => start?.onSettled?.(settled))
    const deps = { ask, onBusy: vi.fn(), startDiscovery, isCurrent: () => true }
    startDiscoverAction({ goal: 'Library', synonyms: [] }, turn, isFollowUp, deps)
    return { ask, start: startDiscovery.mock.calls[0]?.[2] }
  }

  it('answers the user when a page search finds nothing', async () => {
    const { ask, start } = run(false, update({}))
    expect(start).toMatchObject({ answerIfMissing: true })
    await vi.waitFor(() => expect(ask).toHaveBeenCalledOnce())
    expect(ask.mock.calls[0]?.[0]).toMatchObject({
      question: 'take me to my library',
      notOnSite: true,
    })
  })

  it('leaves a found page to the normal announcement', async () => {
    const { ask } = run(false, update({ status: 'found', result: page('/library') }))
    await Promise.resolve()
    expect(ask).not.toHaveBeenCalled()
  })

  it('does not answer again from a follow up turn', async () => {
    const { ask, start } = run(true, update({}))
    expect(start).toMatchObject({ answerIfMissing: false })
    await Promise.resolve()
    expect(ask).not.toHaveBeenCalled()
  })
})
