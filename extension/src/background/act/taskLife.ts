import { errorFromCaught } from '@/lib/backendError'
import { wait } from '@/lib/timing'
import { notifyTab } from '@/messaging'
import { narrateStopped } from '@/narration/narrateFastStop'
import type { CardActivity } from '@/execution/fast/taskCards'
import { BUI_ACT_EVENT_MESSAGE } from '@/services/act/protocol'
import type { ActEnding, ActStartRequest, ActTabEvent, ActTaskEnd } from '@/services/act/protocol'

import { runActTask } from './actLoop'
import type { ActTask } from './actTask'
import { actTrace } from './actTrace'
import { createActVoice, forgetVoice, speakLine } from './actVoice'
import { patchCard, setCard } from './cards'
import { addTask, isLive, ownsTab, removeTask, taskOnTab } from './registry'
import { rememberTask } from './rememberTask'

const HANDOFF_WAIT_MS = 4000

const CARD_ENDINGS: Record<ActEnding, CardActivity> = {
  done: 'done',
  handoff: 'done',
  capped: 'done',
  aborted: 'stopped',
  failed: 'failed',
}

type TaskStart = Omit<ActStartRequest, 'type'> & { tabId: number }

function relayTo(task: ActTask, event: ActTabEvent) {
  const allowed = isLive(task) ? ownsTab(task) : !taskOnTab(task.tabId)
  if (allowed) notifyTab(task.tabId, { type: BUI_ACT_EVENT_MESSAGE, ...event })
}

export function stopTask(task: ActTask, why: string): void {
  if (!isLive(task)) return
  actTrace(task.id, 'abort', why)
  task.voice.stop()
  removeTask(task)
  task.controller.abort()
  task.roundController.abort()
}

export function sayStopped(tabId: number): void {
  const relay = (event: ActTabEvent) => notifyTab(tabId, { type: BUI_ACT_EVENT_MESSAGE, ...event })
  const voiceId = crypto.randomUUID()
  const voice = createActVoice(voiceId, relay)
  void speakLine(voice, 'stopped', narrateStopped()).then(() =>
    voice.idle().then(() => forgetVoice(voiceId)),
  )
}

async function finishTask(task: ActTask, end: ActTaskEnd) {
  if (end.ending === 'handoff') await Promise.race([task.voice.idle(), wait(HANDOFF_WAIT_MS)])
  removeTask(task)
  if (!taskOnTab(task.tabId))
    notifyTab(task.tabId, { type: BUI_ACT_EVENT_MESSAGE, event: 'ended', ...end })
  const activity = CARD_ENDINGS[end.ending]
  patchCard(task.id, { activity, endedAt: Date.now(), summary: task.summary })
  const why = end.error ? `: ${end.error.detail ?? end.error.message}` : ''
  actTrace(task.id, 'end', `${end.ending}${why}`)
  void rememberTask(task, end)
  void task.voice.idle().then(() => forgetVoice(task.id))
}

function newTask(start: TaskStart): ActTask {
  const id = crypto.randomUUID()
  const holder: { task?: ActTask } = {}
  const relay = (event: ActTabEvent) => {
    if (holder.task) relayTo(holder.task, event)
  }
  const task: ActTask = {
    ...start,
    id,
    trail: { current: start.tabId, previous: [] },
    sessionId: '',
    goal: '',
    round: 0,
    done: [],
    spoken: [],
    trusted: false,
    lastTitle: '',
    expectNavigationUntil: 0,
    voice: createActVoice(id, relay),
    controller: new AbortController(),
    roundController: new AbortController(),
    phase: 'running',
    targets: 0,
    awaitingTarget: false,
    relay,
  }
  holder.task = task
  return task
}

async function runTask(task: ActTask) {
  addTask(task)
  const card = { taskId: task.id, tabId: task.tabId, goal: task.transcript, step: '', rounds: 0 }
  setCard({ ...card, activity: 'thinking', background: false, startedAt: Date.now() })
  actTrace(task.id, 'start', task.transcript)
  const end = await runActTask(task).catch((error): ActTaskEnd => ({
    ending: 'failed',
    transcript: task.transcript,
    spoken: task.spoken,
    error: errorFromCaught('internal', error),
  }))
  await finishTask(task, end)
}

export function startTask(start: TaskStart): Promise<void> {
  return runTask(newTask(start))
}
