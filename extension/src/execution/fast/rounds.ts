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

export const MAX_ROUNDS = 15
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

const STEER_PREFIX = 'Then the user said: '
const KEPT_STEERS = 3
// The server takes goals up to 2000 characters; these keep the first request and three steers
// under that with room to spare.
const FIRST_REQUEST_CHARS = 700
const STEER_CHARS = 380

function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text
}

export function withSteer(goal: string, steer: string | undefined): string {
  const words = steer?.replace(/\[[^\]]*\]/g, '').trim()
  if (!words) return goal
  const [first = '', ...steers] = goal.split('\n')
  const latest = `${STEER_PREFIX}${clip(words, STEER_CHARS)}`
  return [clip(first, FIRST_REQUEST_CHARS), ...steers.slice(1 - KEPT_STEERS), latest]
    .filter(Boolean)
    .join('\n')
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
    device: input.device,
    streamAudio: true,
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
