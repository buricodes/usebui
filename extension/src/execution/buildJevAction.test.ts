import { describe, expect, it, vi } from 'vitest'

import { refForElement } from '@/browser/context/domTree'
import type { DecideResult } from '@/services/decide'

import { buildJevAction } from './buildJevAction'

vi.mock('@/services/decide', () => ({
  generateFieldContent: async () => ({ ok: true, data: 'curved monitor' }),
}))

function decision(fields: Partial<DecideResult>): DecideResult {
  return { isActionable: 1, goalProbability: 0, confidence: 0.9, ...fields } as DecideResult
}

const params = { userRequest: 'find a curved monitor under 30,000', userWords: 'find one' }

describe('buildJevAction corrections', () => {
  it('searches inside the site search box instead of the web', async () => {
    document.body.innerHTML = '<input id="q" type="search" aria-label="Search Amazon.in">'
    const ref = refForElement(document.getElementById('q')!)
    const built = await buildJevAction(decision({ action: 'search', target: ref }), params)
    expect(built.ok && built.data?.type).toBe('fill')
  })

  it('clicks a link Jev tried to slide', async () => {
    document.body.innerHTML = '<a id="l" href="#">Under ₹30,000</a>'
    const ref = refForElement(document.getElementById('l')!)
    const built = await buildJevAction(decision({ action: 'slide', target: ref }), params)
    expect(built.ok && built.data?.type).toBe('click')
  })
})
