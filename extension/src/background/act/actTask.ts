import type { BackendError } from '@/lib/backendError'
import type { RoundOutcome } from '@/execution/fast/rounds'
import type { Voice } from '@/execution/fast/sayQueue'
import type { Pause, Wake } from '@/execution/fast/steering'
import type { ActPhase, ActTabEvent, ShotSize } from '@/services/act/protocol'
import type { TabTrail } from '@/execution/fast/tabTracking'
import type {
  ConversationTurn,
  Device,
  Gesture,
  SpokenActivity,
} from '@/types/api/models.generated'

export type ActTask = {
  id: string
  tabId: number
  trail: TabTrail
  windowId?: number
  background: boolean
  gestures?: Gesture[]
  activity?: SpokenActivity
  transcript: string
  recentTurns?: ConversationTurn[]
  device?: Device
  sessionId: string
  goal: string
  round: number
  done: string[]
  spoken: string[]
  trusted: boolean
  lastUrl?: string
  startUrl?: string
  lastTitle: string
  expectNavigationUntil: number
  voice: Voice
  shot?: ShotSize
  controller: AbortController
  roundController: AbortController
  steer?: string
  pendingSteer?: string
  pause?: Pause
  phase: ActPhase
  targets: number
  awaitingTarget: boolean
  earlyWake?: Wake
  wake?: (wake: Wake) => void
  relay: (event: ActTabEvent) => void
  summary?: string
  launchHelper: (goal: string, url: string) => Promise<string>
}

export type RoundResult = RoundOutcome & { error: BackendError | null; log: string[] }

const NAVIGATION_GRACE_MS = 15_000

export function expectNavigation(task: ActTask): void {
  task.expectNavigationUntil = Date.now() + NAVIGATION_GRACE_MS
}

export function roundSignal(task: ActTask): AbortSignal {
  return task.roundController.signal
}

export function interruptRound(task: ActTask): void {
  task.roundController.abort()
  task.voice.interrupt()
}

export function wakeTask(task: ActTask, wake: Wake): void {
  if (task.wake) task.wake(wake)
  else task.earlyWake = wake
}

export function moveToTab(task: ActTask, trail: TabTrail): void {
  task.trail = trail
  task.tabId = trail.current
}
