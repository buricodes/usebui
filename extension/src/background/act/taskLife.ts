import { errorFromCaught } from '@/lib/backendError'
import { wait } from '@/lib/timing'
import { notifyTab } from '@/messaging'
import { narrateStopped } from '@/narration/narrateFastStop'
import { canStartHelper } from '@/execution/fast/tabTracking'
import { spokenSummary } from '@/execution/fast/taskCards'
import type { CardActivity } from '@/execution/fast/taskCards'
import { BUI_ACT_EVENT_MESSAGE } from '@/services/act/protocol'
import type { ActEnding, ActStartRequest, ActTabEvent, ActTaskEnd } from '@/services/act/protocol'
import type { Device } from '@/types/api/models.generated'

import { runActTask } from './actLoop'
import { expectNavigation } from './actTask'
import type { ActTask } from './actTask'
import { actTrace } from './actTrace'
import { createActVoice, forgetVoice, speakLine, speakPolitely } from './actVoice'
import { patchCard, setCard } from './cards'
import { addChatLine } from '../chat/chatLog'
import { addTask, helperCount, isLive, ownsTab, removeTask, taskById, taskOnTab } from './registry'
import { noteHelperMove } from './helperFocus'
import { rememberTask } from './rememberTask'

const HANDOFF_WAIT_MS = 4000

const helperWindows = new Map<string, number>()

const CARD_ENDINGS: Record<ActEnding, CardActivity> = {
  done: 'done',
  handoff: 'done',
  capped: 'done',
  aborted: 'stopped',
  failed: 'failed',
}

type TaskStart = Omit<ActStartRequest, 'type'> & { tabId: number; background: boolean }

function relayTo(task: ActTask, event: ActTabEvent) {
  const allowed = isLive(task) ? ownsTab(task) : !taskOnTab(task.tabId)
  if (allowed) notifyTab(task.tabId, { type: BUI_ACT_EVENT_MESSAGE, ...event })
}

function activeTabRelay(event: ActTabEvent) {
  void chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
    if (tab?.id !== undefined) notifyTab(tab.id, { type: BUI_ACT_EVENT_MESSAGE, ...event })
  })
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

function finalEnd(task: ActTask, end: ActTaskEnd): ActTaskEnd {
  return task.background && end.ending === 'handoff' ? { ...end, ending: 'done' } : end
}

function afterHelper(task: ActTask, end: ActTaskEnd) {
  const line = task.spoken.at(-1) ?? spokenSummary(task.summary ?? '')
  if (end.ending !== 'done' || !line) return
  addChatLine('bui', line)
  void speakPolitely(line, activeTabRelay)
}

async function finishTask(task: ActTask, raw: ActTaskEnd) {
  const end = finalEnd(task, raw)
  if (end.ending === 'handoff') await Promise.race([task.voice.idle(), wait(HANDOFF_WAIT_MS)])
  removeTask(task)
  if (!taskOnTab(task.tabId))
    notifyTab(task.tabId, { type: BUI_ACT_EVENT_MESSAGE, event: 'ended', ...end })
  const activity = CARD_ENDINGS[end.ending]
  patchCard(task.id, { activity, endedAt: Date.now(), summary: task.summary })
  const why = end.error ? `: ${end.error.detail ?? end.error.message}` : ''
  actTrace(task.id, 'end', `${end.ending}${why}`)
  if (task.background) afterHelper(task, end)
  else void rememberTask(task, end)
  if (task.background) void closeUnwatchedHelper(task.id)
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
    voice: createActVoice(id, relay, start.background),
    controller: new AbortController(),
    roundController: new AbortController(),
    phase: 'running',
    targets: 0,
    awaitingTarget: false,
    relay,
    launchHelper: (goal, url) =>
      launchHelper({ goal, url, windowId: task.windowId, device: task.device }),
  }
  holder.task = task
  return task
}

async function runTask(task: ActTask) {
  addTask(task)
  const card = { taskId: task.id, tabId: task.tabId, goal: task.transcript, step: '', rounds: 0 }
  setCard({ ...card, activity: 'thinking', background: task.background, startedAt: Date.now() })
  actTrace(task.id, task.background ? 'helper' : 'start', task.transcript)
  const end = await runActTask(task).catch((error): ActTaskEnd => ({
    ending: 'failed',
    transcript: task.transcript,
    spoken: task.spoken,
    error: errorFromCaught('internal', error),
  }))
  await finishTask(task, end)
}

type HelperStart = { goal: string; url: string; windowId?: number; device?: Device }

export function isHelperWindow(windowId: number): boolean {
  return [...helperWindows.values()].includes(windowId)
}

async function openHelperWindow(windowId: number | undefined, url: string) {
  noteHelperMove()
  const below = await chrome.windows
    .get(windowId ?? chrome.windows.WINDOW_ID_CURRENT)
    .catch(() => undefined)
  const bounds = { left: below?.left, top: below?.top, width: below?.width, height: below?.height }
  const opened = await chrome.windows
    .create({ url, focused: false, type: 'normal', ...bounds })
    .catch(() => undefined)
  return opened?.tabs?.[0]
}

async function launchHelper(start: HelperStart): Promise<string> {
  if (!canStartHelper(helperCount())) return 'refused: three helpers are already running'
  const { goal, url, device } = start
  const tab = await openHelperWindow(start.windowId, url)
  if (tab?.id === undefined) return 'could not open a window for the helper'
  const helper = newTask({ transcript: goal, tabId: tab.id, background: true, device })
  helper.windowId = tab.windowId
  if (tab.windowId !== undefined) helperWindows.set(helper.id, tab.windowId)
  helper.lastUrl = url
  helper.startUrl = url
  expectNavigation(helper)
  void runTask(helper)
  return 'ok, helper started'
}

export function closeHelperWindow(taskId: string): void {
  const windowId = helperWindows.get(taskId)
  if (windowId === undefined || taskById(taskId)) return
  helperWindows.delete(taskId)
  void chrome.windows.remove(windowId).catch(() => undefined)
}

async function closeUnwatchedHelper(taskId: string): Promise<void> {
  const windowId = helperWindows.get(taskId)
  if (windowId === undefined) return
  const window = await chrome.windows.get(windowId).catch(() => undefined)
  if (!window?.focused) closeHelperWindow(taskId)
}

export function startTask(start: TaskStart): Promise<void> {
  return runTask(newTask(start))
}
