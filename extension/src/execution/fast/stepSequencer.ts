import { clamp } from '@/lib/geometry'
import type { ActStep } from '@/types/api/models.generated'

import { outcomeLine } from './doneLog'
import { placeOf } from './stepPlan'

export const AUDIO_WAIT_MS = 1200
export const DEFAULT_GAP_MS = 350
const MIN_GAP_MS = 250
const MAX_GAP_MS = 900
const SPREAD_SHARE = 0.8

export type SequencerVoice = {
  idle: () => Promise<void>
  arrived: (key: string, withinMs: number) => Promise<string | null>
  speak: (key: string, jot: string, spoken?: string) => Promise<number | null>
  caption: (key: string, text: string, canPlay: () => boolean) => void
}

export type SequencerDeps = {
  run: (step: ActStep) => Promise<string>
  voice: SequencerVoice
  keyOf: (say: ActStep) => string
  onSay: (say: ActStep) => void
  wait: (ms: number) => Promise<void>
  now: () => number
  isStopped: () => boolean
}

type SequencedRound = { log: string[]; terminal: ActStep | null }

type Segment = { say: ActStep | null; sayAt: number; actions: ActStep[]; consumed: number }

export function actionGapMs(durationS: number | null, actionCount: number): number {
  if (!durationS) return DEFAULT_GAP_MS
  const spread = (durationS * 1000 * SPREAD_SHARE) / Math.max(1, actionCount)
  return clamp(spread, MIN_GAP_MS, MAX_GAP_MS)
}

function addStep(segments: Segment[], step: ActStep, now: number): boolean {
  const kind = placeOf(step.kind)
  if (kind === 'stop') return true
  if (kind === 'voice') {
    segments.push({ say: step, sayAt: now, actions: [], consumed: 0 })
  } else {
    if (segments.length === 0) segments.push({ say: null, sayAt: 0, actions: [], consumed: 0 })
    segments.at(-1)?.actions.push(step)
  }
  return false
}

type Round = { deps: SequencerDeps; segments: Segment[]; log: string[] }

async function voiceSegment(round: Round, segment: Segment, say: ActStep) {
  const { deps, segments, log } = round
  await deps.voice.idle()
  if (deps.isStopped()) return null
  const key = deps.keyOf(say)
  const text = say.text?.trim() ?? ''
  const audio = await deps.voice.arrived(key, segment.sayAt + AUDIO_WAIT_MS - deps.now())
  deps.onSay(say)
  log.push(outcomeLine(say, ''))
  if (audio) return deps.voice.speak(key, say.value?.trim() ?? '', text)
  deps.voice.caption(key, text, () => segments.at(-1) === segment)
  return null
}

export function createStepSequencer(deps: SequencerDeps) {
  const segments: Segment[] = []
  const log: string[] = []
  let terminal: ActStep | null = null
  let closed = false
  let wake: (() => void) | null = null
  const round: Round = { deps, segments, log }

  function nudge() {
    const resume = wake
    wake = null
    resume?.()
  }

  function sleep(): Promise<void> {
    return new Promise((resolve) => (wake = resolve))
  }

  function hasMore(segment: Segment): boolean {
    return segment.consumed < segment.actions.length
  }

  async function playSegment(segment: Segment) {
    const durationS = segment.say ? await voiceSegment(round, segment, segment.say) : null
    let lastAt = -Infinity
    while (!deps.isStopped()) {
      if (!hasMore(segment)) {
        if (closed || segments.at(-1) !== segment) return
        await sleep()
        continue
      }
      const gap = actionGapMs(durationS, segment.actions.length)
      const due = lastAt + gap - deps.now()
      if (due > 0) await deps.wait(due)
      if (deps.isStopped()) return
      lastAt = deps.now()
      const action = segment.actions[segment.consumed++]!
      log.push(await deps.run(action).catch(() => `${action.kind}: failed`))
    }
  }

  async function drive() {
    for (let index = 0; !deps.isStopped(); index++) {
      while (!segments[index] && !closed) await sleep()
      const segment = segments[index]
      if (!segment) return
      await playSegment(segment)
    }
  }

  const driving = drive()

  return {
    push(step: ActStep) {
      if (closed) return
      if (addStep(segments, step, deps.now())) {
        terminal = step
        closed = true
      }
      nudge()
    },
    close() {
      closed = true
      nudge()
    },
    finished(): Promise<SequencedRound> {
      return driving.then(() => ({ log: [...log], terminal }))
    },
  }
}
