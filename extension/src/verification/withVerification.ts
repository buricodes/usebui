import { wait } from '@/lib/timing'
import type { BrowserContext, ContextVerification } from '@/types/browserContext'

import { compareContexts } from './compareContexts'
import { getBrowserContext } from '@/browser/context'

const SETTLE_DELAY_MS = 300

export type VerifiedResult<T> = {
  result: T
  before: BrowserContext
  after: BrowserContext
  verification: ContextVerification
}

export async function withVerification<T>(perform: () => Promise<T>): Promise<VerifiedResult<T>> {
  const before = getBrowserContext()
  const result = await perform()
  await wait(SETTLE_DELAY_MS)
  const after = getBrowserContext()
  return { result, before, after, verification: compareContexts(before, after) }
}
