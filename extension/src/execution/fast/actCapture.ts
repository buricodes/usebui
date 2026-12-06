import { getBrowserContext } from '@/browser/context'
import { diffContextSnapshots, formatChangesForModel } from '@/browser/context/diffContext'
import { buildContextSnapshot } from '@/browser/context/domTree'
import { mainImage } from '@/browser/dom/mainImage'
import type { ContextSnapshot } from '@/browser/context/domTree'
import type { ActCapture } from '@/services/act/protocol'
import { waitForSettle } from '@/verification/waitForSettle'

import { describePageChange } from './rounds'

let baseline: { url: string; snapshot: ContextSnapshot } | null = null

function changesSince(snapshot: ContextSnapshot): string[] | null {
  if (!baseline || baseline.url !== location.href) return null
  return formatChangesForModel(diffContextSnapshots(baseline.snapshot, snapshot))
}

const AWAIT_CHANGE_MS = 3000

export async function captureForAct(
  previousUrl: string | undefined,
  settle: boolean,
  awaitChange = false,
): Promise<ActCapture> {
  const started = performance.now()
  if (settle) await waitForSettle(location.href, awaitChange ? AWAIT_CHANGE_MS : 0)
  const settleMs = Math.round(performance.now() - started)
  const snapshot = buildContextSnapshot()
  const context = getBrowserContext()
  const changes = settle ? changesSince(snapshot) : null
  baseline = { url: location.href, snapshot }
  const lastResult = describePageChange(previousUrl, context, changes)
  return { context, lastResult, settleMs, image: mainImage() }
}
