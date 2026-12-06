import { oneOf } from '@/narration/oneOf'
import type { AgentPlanStep } from '@/types/api/models.generated'

export const FIRST_CHECK_IN_MS = 90_000
export const CHECK_IN_EVERY_MS = 150_000
export const MAX_CHECK_INS = 3
const MINUTE_MS = 60_000

export type CheckIn = {
  label: string
  startedAt: number
  plan: AgentPlanStep[]
  waiting: boolean
  told: number
  /** When Bui last spoke about this helper, or started watching it: the next check-in counts from here. */
  lastAt: number
}

export function newCheckIn(
  label: string,
  startedAt: number,
  watchedFrom = startedAt,
  waiting = false,
): CheckIn {
  return { label, startedAt, plan: [], waiting, told: 0, lastAt: watchedFrom }
}

export function checkInDue(checkIn: CheckIn, now: number): boolean {
  if (checkIn.waiting || checkIn.told >= MAX_CHECK_INS) return false
  const gap = checkIn.told === 0 ? FIRST_CHECK_IN_MS : CHECK_IN_EVERY_MS
  return now - checkIn.lastAt >= gap
}

export function noteToldCheckIn(checkIn: CheckIn, now: number) {
  checkIn.told += 1
  checkIn.lastAt = now
}

export function noteWaiting(checkIn: CheckIn, waiting: boolean, now: number) {
  if (checkIn.waiting && !waiting) checkIn.lastAt = now
  checkIn.waiting = waiting
}

function minutesLeft(checkIn: CheckIn, now: number): number | null {
  const done = checkIn.plan.filter((step) => step.status === 'completed').length
  const left = checkIn.plan.length - done
  if (done === 0 || left === 0) return null
  return Math.max(1, Math.round((((now - checkIn.startedAt) / done) * left) / MINUTE_MS))
}

function howLong(minutes: number | null): string {
  if (minutes === null) return oneOf('It needs a little longer.', 'Bit more time on this one.')
  if (minutes === 1) return oneOf('About a minute to go.', 'Nearly there, a minute or so.')
  if (minutes <= 3) return 'A couple more minutes.'
  return `About ${minutes} more minutes.`
}

function nowDoing(plan: AgentPlanStep[]): string {
  const step = plan.find((each) => each.status === 'in_progress')?.step
  return step ? ` Right now: ${step.charAt(0).toLowerCase()}${step.slice(1)}.` : ''
}

export function checkInLine(checkIn: CheckIn, now: number): string {
  const opener = oneOf(
    `Still digging into ${checkIn.label}.`,
    `Quick update on ${checkIn.label}.`,
    `Still working on ${checkIn.label}.`,
  )
  return `${opener}${nowDoing(checkIn.plan)} ${howLong(minutesLeft(checkIn, now))}`
}
