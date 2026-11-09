import { useSyncExternalStore } from 'react'

import type { DecideResult, RankedChoice } from '@/services/decide'

export type JevLiveStep = {
  index: number
  action: string
  targetLabel?: string
  value?: string
  gate: string
  top: RankedChoice[]
  goalDone?: number
  lastStepOk?: number
  stuck?: number
  blocker?: string
  stage?: string
  changes?: string[]
  tripwires?: string[]
  path?: string
  ms?: number
}

export type JevLiveState = {
  taskId: string
  goal: string
  userWords: string
  phase: 'deciding' | 'acting' | 'settling' | 'ended'
  steps: JevLiveStep[]
  pending?: DecideResult
  notes: string[]
  ending?: string
  spoken?: string
  startedAt: number
  updatedAt: number
  endedAt?: number
}

const MAX_NOTES = 6

let state: JevLiveState | null = null
const listeners = new Set<() => void>()

function publish(next: JevLiveState | null) {
  state = next ? { ...next, updatedAt: Date.now() } : null
  for (const listener of listeners) listener()
}

function update(change: (current: JevLiveState) => JevLiveState) {
  if (state) publish(change(state))
}

export const jevLive = {
  start(taskId: string, goal: string, userWords: string) {
    publish({
      taskId,
      goal,
      userWords,
      phase: 'deciding',
      steps: [],
      notes: [],
      startedAt: Date.now(),
      updatedAt: Date.now(),
    })
  },
  decided(decision: DecideResult) {
    update((current) => ({ ...current, phase: 'acting', pending: decision }))
  },
  acting(step: Omit<JevLiveStep, 'top'>) {
    update((current) => ({
      ...current,
      phase: 'settling',
      steps: [
        ...current.steps,
        {
          ...step,
          top: current.pending?.targetRanking?.slice(0, 3) ?? [],
          goalDone: current.pending?.goalDone,
          lastStepOk: current.pending?.lastStepOk,
          stuck: current.pending?.stuckProbability,
          blocker: current.pending?.blocker,
          stage: current.pending?.stage,
        },
      ],
    }))
  },
  result(changes: string[], tripwires: string[], path: string, ms: number) {
    update((current) => {
      const steps = [...current.steps]
      const last = steps.at(-1)
      if (last) steps[steps.length - 1] = { ...last, changes, tripwires, path, ms }
      return { ...current, phase: 'deciding', steps }
    })
  },
  note(text: string) {
    update((current) => ({ ...current, notes: [...current.notes, text].slice(-MAX_NOTES) }))
  },
  end(ending: string) {
    update((current) => ({ ...current, phase: 'ended', ending, endedAt: Date.now() }))
  },
  stopped(taskId: string) {
    update((current) =>
      current.taskId === taskId && current.phase !== 'ended'
        ? { ...current, phase: 'ended', ending: 'crashed', endedAt: Date.now() }
        : current,
    )
  },
  spoken(taskId: string, text: string) {
    update((current) => (current.taskId === taskId ? { ...current, spoken: text } : current))
  },
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function isJevThinking(state: JevLiveState | null): boolean {
  return state?.phase === 'deciding'
}

export function useJevLive(): JevLiveState | null {
  return useSyncExternalStore(subscribe, () => state)
}
