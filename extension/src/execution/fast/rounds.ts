import { truncate } from '@/lib/text'
import type {
  ActEnd,
  ActRequest,
  ActStep,
  BrowserContext,
  ActTab,
  ConversationTurn,
  Device,
  Gesture,
  SpokenActivity,
} from '@/types/api/models.generated'

import { trimDoneLog } from './doneLog'

export const MAX_ROUNDS = 25
const RESULT_LINES = 6
const RESULT_CHARS = 600

export type RoundOutcome = { end: ActEnd | null; terminal: ActStep | null; failed: boolean }

type NextMove = 'continue' | 'finish' | 'handoff' | 'capped'

export function nextMove(outcome: RoundOutcome, round: number): NextMove {
  if (outcome.terminal?.kind === 'handoff') return 'handoff'
  if (outcome.failed || outcome.terminal?.kind === 'done') return 'finish'
  const wantsNext = outcome.terminal?.kind === 'next' || outcome.end?.next === true
  if (!wantsNext) return 'finish'
  return round + 1 >= MAX_ROUNDS ? 'capped' : 'continue'
}

export function nextGoal(current: string, end: ActEnd | null, next: ActStep | null): string {
  return end?.goal || current || next?.text || ''
}

export type RoundInput = {
  round: number
  sessionId: string
  transcript: string
  goal: string
  done: string[]
  context: BrowserContext
  lastResult?: string
  steer?: string
  screenshot?: string
  shot?: { width: number; height: number }
  recentTurns?: ConversationTurn[]
  gestures?: Gesture[]
  activity?: SpokenActivity
  tabs?: ActTab[]
  background?: boolean
  device?: Device
}

function nonEmpty<T>(list: T[] | undefined): T[] | undefined {
  return list && list.length > 0 ? list : undefined
}

function roundFields(input: RoundInput): Partial<ActRequest> {
  if (input.round === 0) {
    const { transcript } = input
    return {
      transcript,
      recentTurns: nonEmpty(input.recentTurns),
      gestures: nonEmpty(input.gestures),
      activity: input.activity,
    }
  }
  return {
    goal: input.goal || input.transcript,
    done: trimDoneLog(input.done),
    lastResult: input.lastResult || undefined,
  }
}

export function buildActRequest(input: RoundInput): ActRequest {
  return {
    ...roundFields(input),
    context: input.context,
    sessionId: input.sessionId,
    round: input.round,
    steer: input.steer || undefined,
    screenshot: input.screenshot,
    shotWidth: input.shot?.width,
    shotHeight: input.shot?.height,
    tabs: input.tabs,
    background: input.background || undefined,
    device: input.device,
  }
}

type PageNow = { url: string; title: string }

export function describePageChange(
  previousUrl: string | undefined,
  page: PageNow,
  changes: string[] | null,
): string {
  const lines: string[] = []
  if (previousUrl && previousUrl !== page.url) {
    lines.push(`now on "${page.title}" (${page.url})`)
  }
  if (changes) lines.push(...changes.slice(0, RESULT_LINES))
  if (lines.length === 0) return 'no visible change'
  return truncate(lines.join('; '), RESULT_CHARS)
}
