import type { BrowserContext, ContextVerification } from '@/types/browserContext'

import { compareContexts } from './compareContexts'
import { waitForSettle } from './waitForSettle'
import type { SettleResult } from './waitForSettle'
import { getBrowserContext } from '@/browser/context'

export type VerifiedResult<T> = {
  result: T
  before: BrowserContext
  after: BrowserContext
  verification: ContextVerification
  settle: SettleResult
}

export async function withVerification<T>(perform: () => Promise<T>): Promise<VerifiedResult<T>> {
  const before = getBrowserContext()
  const result = await perform()
  const settle = await waitForSettle(before.url)
  const after = getBrowserContext()
  return { result, before, after, verification: compareContexts(before, after), settle }
}
