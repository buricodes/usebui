import { describe, expect, it, vi } from 'vitest'

import { followUpFromFindings } from './quietResearch'

vi.mock('@/messaging', () => ({ notify: () => undefined, trySend: async () => undefined }))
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
