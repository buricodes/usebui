import { describe, expect, it, vi } from 'vitest'

import { followUpFromFindings, researchQuietly } from './quietResearch'
import type { DoingRun } from './useDoingLoop'

const looked = vi.hoisted(() => ({ source: 'navigator', action: 'done' }))
const hiddenTabs = vi.hoisted(() => vi.fn(async () => undefined))

vi.mock('@/messaging', () => ({ notify: () => undefined, trySend: hiddenTabs }))
vi.mock('@/browser/context', () => ({
  getBrowserContext: () => ({ primaryContent: 'AB-123 Export button broken, In Progress' }),
}))
vi.mock('@/services/decide/decideClient', () => ({
  requestNextAction: async () => ({ ok: true, data: { ...looked } }),
}))
vi.mock('@/services/trace/traceClient', () => ({ traceJev: () => undefined }))
vi.mock('./taskSteps', () => ({ withSteps: async (run: unknown) => run }))

const page = { url: 'https://steamdb.info/app/271590/', title: 'GTA V', text: 'Lowest $7.49' }

describe('followUpFromFindings', () => {
  it('answers from the pages read, naming what each one was for, with no web search', () => {
    const followUp = followUpFromFindings('say the lowest prices', [
      { goal: 'GTA V price history', ending: 'done', page },
      { goal: 'Wukong price history', ending: 'timed-out', page: null },
    ])
    expect(followUp.kind).toBeUndefined()
    expect(followUp.pages).toEqual([{ ...page, title: 'Checked for "GTA V price history": GTA V' }])
    expect(followUp.question).toContain('offer to look it up on the web')
  })

  it('falls back to a web search only when no hidden tab read anything', () => {
    const followUp = followUpFromFindings('say the lowest prices', [
      { goal: 'GTA V price history', ending: 'timed-out', page: null },
    ])
    expect(followUp).toEqual({
      question: 'say the lowest prices',
      kind: 'lookup',
      notOnSite: true,
    })
  })
})

describe('researchQuietly', () => {
  const run = {
    taskId: 't1',
    goal: 'Find the status of AB-123',
    userWords: "what's the status of AB-123",
    answerAfter: 'What is the status of AB-123?',
  } as DoingRun

  it('answers from the screen without hidden tabs when the answer is already there', async () => {
    hiddenTabs.mockClear()
    const followUp = await researchQuietly(run, new AbortController().signal)
    expect(hiddenTabs).not.toHaveBeenCalled()
    expect(followUp?.pages?.[0]?.text).toContain('In Progress')
    expect(followUp?.question).toContain('page the user is looking at')
  })

  it('goes to hidden tabs when the screen does not answer it', async () => {
    looked.action = 'click'
    hiddenTabs.mockClear()
    await researchQuietly(run, new AbortController().signal)
    expect(hiddenTabs).toHaveBeenCalledOnce()
    looked.action = 'done'
  })
})
