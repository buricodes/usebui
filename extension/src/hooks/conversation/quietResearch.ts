import { getBrowserContext } from '@/browser/context'
import { notify, trySend } from '@/messaging'
import { requestNextAction } from '@/services/decide/decideClient'
import { BUI_QUIET_CANCEL_MESSAGE, BUI_QUIET_RESEARCH_MESSAGE } from '@/services/research/protocol'
import type { QuietFinding } from '@/services/research/protocol'
import { traceJev } from '@/services/trace/traceClient'
import { FollowUpKindLookup } from '@/types/api/models.generated'
import type { TaskFollowUp } from '@/types/api/models.generated'

import { withSteps } from './taskSteps'
import type { DoingRun } from './useDoingLoop'

const READ_NOTE =
  'Bui checked each one in hidden tabs on this site and read the pages below. Answer now as a "reply" from these pages and never start the lookup again. For anything they do not answer, say which in a few friendly words and offer to look it up on the web.'

const ON_SCREEN_NOTE =
  'The answer is on the page the user is looking at right now, below. Answer now as a "reply" from it and never start a lookup.'

async function answeredOnScreen(run: DoingRun, question: string): Promise<TaskFollowUp | null> {
  const context = getBrowserContext()
  const looked = await requestNextAction({
    context,
    userRequest: question,
    userWords: run.userWords,
    taskId: run.taskId,
  })
  if (!looked.ok || looked.data.source !== 'navigator' || looked.data.action !== 'done') return null
  traceJev(run.taskId, 'quiet research', 'answer already on screen, no hidden tabs')
  const page = { url: location.href, title: document.title, text: context.primaryContent ?? '' }
  return { question: `${question}. ${ON_SCREEN_NOTE}`, pages: [page] }
}

export function followUpFromFindings(question: string, findings: QuietFinding[]): TaskFollowUp {
  const pages = findings.flatMap(({ goal, page }) =>
    page ? [{ ...page, title: `Checked for "${goal}": ${page.title}` }] : [],
  )
  if (pages.length === 0) return { question, kind: FollowUpKindLookup, notOnSite: true }
  return { question: `${question}. ${READ_NOTE}`, pages }
}

async function findInHiddenTabs(run: DoingRun, steps: string[], signal: AbortSignal) {
  const cancel = () => notify({ type: BUI_QUIET_CANCEL_MESSAGE, runId: run.taskId })
  signal.addEventListener('abort', cancel, { once: true })
  const findings = await trySend({
    type: BUI_QUIET_RESEARCH_MESSAGE,
    runId: run.taskId,
    startUrl: location.href,
    steps,
    answerAfter: run.answerAfter,
  })
  signal.removeEventListener('abort', cancel)
  return findings ?? []
}

export async function researchQuietly(
  run: DoingRun,
  signal: AbortSignal,
): Promise<TaskFollowUp | null> {
  const question = run.answerAfter ?? (run.userWords || run.goal)
  const onScreen = await answeredOnScreen(run, question)
  if (onScreen || signal.aborted) return signal.aborted ? null : onScreen
  const planned = await withSteps(run)
  const steps = [planned.goal, ...(planned.laterSteps ?? [])]
  const findings = await findInHiddenTabs(run, steps, signal)
  if (signal.aborted) return null
  traceJev(
    run.taskId,
    'quiet research',
    findings.map(({ goal, ending }) => `${goal}: ${ending}`).join(' | '),
  )
  return followUpFromFindings(question, findings)
}
