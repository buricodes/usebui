import { actedIn, describeEnding, describeEndingContext } from '@/execution/jevSummary'
import type { JevLoopEnding, JevLoopOutcome } from '@/execution/jevTypes'
import { FollowUpKindEnding } from '@/types/api/models.generated'
import type { TaskFollowUp } from '@/types/api/models.generated'

type FollowUpRun = { answerAfter?: string; fromFollowUp?: boolean }

const QUICK_ENDINGS = new Set<JevLoopEnding>(['done', 'goal-reached'])

const EXPLAIN_ENDINGS = new Set<JevLoopEnding>(['partly-done', 'unverified', 'value-lost'])

const ANSWER_ENDINGS = new Set<JevLoopEnding>([
  'done',
  'goal-reached',
  'repeated-done',
  'left-for-user',
  'partly-done',
  'unverified',
])

const EXPLAIN_QUESTION =
  'say in a sentence or two what got done and what is still not done, and why, if the page shows a reason'

export function followUpFor(run: FollowUpRun, outcome: JevLoopOutcome): TaskFollowUp | undefined {
  const { ending } = outcome
  if (run.fromFollowUp || ending === 'aborted') return undefined
  if (run.answerAfter && ANSWER_ENDINGS.has(ending)) return { question: run.answerAfter }
  if (QUICK_ENDINGS.has(ending) && actedIn(outcome)) return undefined
  if (EXPLAIN_ENDINGS.has(ending)) {
    return { question: `${EXPLAIN_QUESTION}. How it ended: ${describeEnding(outcome)}` }
  }
  const question = `${describeEnding(outcome)}. ${describeEndingContext(outcome)}`.trim()
  return { question, kind: FollowUpKindEnding }
}
