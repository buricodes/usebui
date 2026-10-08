import type { ExecutableAction } from '@/ai/buiAction'
import type { FinalVerb } from '@/ai/turnAction'
import type { ObservationEvent } from '@/execution/outcome'
import type { ContextVerification } from '@/types/browserContext'

import { describeJevStep } from './jevSummary'
import type { JevEndingDetail, JevLoopEnding, JevLoopParams, JevStepRecord } from './jevTypes'
import type { GateVerdict } from './safetyGate'

export type StepTimings = {
  decideMs: number
  pageMapMs: number
  valueMs: number
  actMs: number
  settleMs: number
  snapshotMs: number
}

function bulletList(lines: string[]): string[] {
  return lines.length > 0 ? lines.map((line) => `  - ${line}`) : ['  (nothing)']
}

export function startText(
  params: JevLoopParams,
  allowedFinalAction: FinalVerb | undefined,
): string {
  return [
    `user's words: ${JSON.stringify(params.userWords ?? '')}`,
    `goal: ${params.userRequest}`,
    `values: ${JSON.stringify(params.values ?? {})}`,
    `finalAction: ${params.finalAction ?? '(none)'}${allowedFinalAction !== params.finalAction ? ' (dropped: user asked to draft)' : ''}`,
    `mode: ${params.mode ?? 'do'}`,
    `start at step ${params.startIteration ?? 0}${params.rescued ? ', resumed after a discovery rescue' : ''}`,
    `page: ${document.title} (${window.location.href})`,
  ].join('\n')
}

export function actionText(
  action: ExecutableAction,
  fromVision: boolean,
  target: string | undefined,
  targetLabel: string | undefined,
  found: boolean,
  verdict: GateVerdict,
  finalAllowed: boolean,
): string {
  const label = targetLabel ? JSON.stringify(targetLabel) : ''
  const missing = !found && target ? ' (element not found on the page)' : ''
  const final =
    verdict.kind === 'final'
      ? ` (${verdict.verb}, allowed: ${finalAllowed ? 'yes' : 'no'})`
      : verdict.kind === 'blocked'
        ? ` (${verdict.reason})`
        : ''
  return [
    `${fromVision ? 'from vision: ' : ''}${JSON.stringify(action)}`,
    `target: ${target ?? '(none)'} ${label}${missing}`,
    `safety gate: ${verdict.kind}${final}`,
  ].join('\n')
}

export function resultText(
  verification: ContextVerification,
  events: ObservationEvent[],
  path: JevStepRecord['path'],
  timings: StepTimings,
  changeLines: string[],
  tripwires: string[],
): string {
  const { decideMs, pageMapMs, valueMs, actMs, settleMs, snapshotMs } = timings
  return [
    `verification: ${JSON.stringify(verification)}`,
    `events: ${JSON.stringify(events)}`,
    `path: ${path} · decide ${decideMs} ms (page map ${pageMapMs} ms) · value ${valueMs} ms · act ${actMs} ms · settle ${settleMs} ms · snapshots ${Math.round(snapshotMs)} ms`,
    `what changed on the page (${changeLines.length}):`,
    ...bulletList(changeLines),
    `tripwires (${tripwires.length}):`,
    ...bulletList(tripwires),
  ].join('\n')
}

export function endText(
  ending: JevLoopEnding,
  detail: JevEndingDetail | undefined,
  steps: JevStepRecord[],
  totalMs: number,
): string {
  return [
    `ending: ${ending}`,
    detail ? `detail: ${JSON.stringify(detail)}` : '',
    `steps taken: ${steps.length}, total ${totalMs} ms`,
    ...steps.map((step, index) => `  ${index + 1}. ${describeJevStep(step)}`),
  ]
    .filter(Boolean)
    .join('\n')
}
