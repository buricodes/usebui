import { makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { wait } from '@/lib/timing'
import { noteLine, outcomeLine } from '@/execution/fast/doneLog'
import { sayKey } from '@/execution/fast/sayQueue'
import { createStepSequencer } from '@/execution/fast/stepSequencer'
import { cleanNote, humaniseLine } from '@/execution/fast/taskCards'
import { TARGET_LIMIT } from '@/execution/fast/steering'
import {
  mayChangePage,
  needsRealInput,
  placeOf,
  waitMs,
  webAddress,
} from '@/execution/fast/stepPlan'
import type { StepPlace } from '@/execution/fast/stepPlan'
import type { ActStreamEvent } from '@/services/act/actEvents'
import { AudioFormatPCM16, ErrorStageTTS } from '@/types/api/models.generated'
import type {
  ActAudio,
  ActEnd,
  ActError,
  ActKind,
  ActRequest,
  ActStep,
} from '@/types/api/models.generated'

import { actTrace, sinceMs } from './actTrace'
import { streamAct } from './actStream'
import { expectNavigation, roundSignal } from './actTask'
import type { ActTask, RoundResult } from './actTask'
import { holdDebugger } from '../trustedInput/session'
import { runStepInTab } from './tabBridge'
import { addChatLine } from '../chat/chatLog'
import { appendTrail, patchCard } from './cards'
import { closeTab, openNewTab, startAgent, stopAgent, switchTab, tellAgent } from './tabSteps'

type Performer = (task: ActTask, step: ActStep) => Promise<string>

async function open(task: ActTask, step: ActStep): Promise<string> {
  const url = webAddress(step.url)
  if (!url) return 'refused: not a web address'
  await chrome.tabs.update(task.tabId, { url })
  return 'ok, opening'
}

async function goBack(task: ActTask, step: ActStep): Promise<string> {
  const moved =
    step.kind === 'back' ? chrome.tabs.goBack(task.tabId) : chrome.tabs.goForward(task.tabId)
  return moved.then(
    () => `ok, going ${step.kind}`,
    () => `no page to go ${step.kind} to`,
  )
}

async function onPage(task: ActTask, step: ActStep): Promise<string> {
  if (needsRealInput(step.kind)) task.trusted = await holdDebugger(task.tabId)
  const run = { step, trusted: task.trusted, shot: task.shot }
  return runStepInTab(task.tabId, run, roundSignal(task))
}

async function showTarget(task: ActTask, step: ActStep): Promise<string> {
  if (task.targets >= TARGET_LIMIT) return 'walkthrough limit reached'
  const result = await onPage(task, step)
  if (!result.startsWith('ok')) return result
  task.targets += 1
  task.awaitingTarget = true
  return result
}

const TAB_STEPS: Partial<Record<ActKind, Performer>> = {
  open,
  back: goBack,
  forward: goBack,
  newtab: openNewTab,
  switchtab: switchTab,
  closetab: closeTab,
  helper: startAgent,
  tell: tellAgent,
  stophelper: stopAgent,
}

const PERFORMERS: Record<StepPlace, Performer> = {
  voice: async () => '',
  page: (task, step) => (step.kind === 'target' ? showTarget(task, step) : onPage(task, step)),
  tab: (task, step) => TAB_STEPS[step.kind]?.(task, step) ?? Promise.resolve('not a tab step'),
  clock: (_task, step) => wait(waitMs(step)).then(() => 'ok'),
  stop: async () => '',
}

async function runStep(task: ActTask, step: ActStep): Promise<string> {
  const started = performance.now()
  const changes = mayChangePage(step.kind)
  if (changes) expectNavigation(task)
  const result = await PERFORMERS[placeOf(step.kind)](task, step)
  if (changes) expectNavigation(task)
  const line = outcomeLine(step, result)
  appendTrail(task.id, humaniseLine(line))
  patchCard(task.id, { step: humaniseLine(line), activity: 'acting' })
  actTrace(task.id, 'step', `round ${task.round} #${step.index} ${sinceMs(started)}ms ${line}`)
  return line
}

function noteSay(task: ActTask, say: ActStep) {
  const text = say.text?.trim()
  if (!text) return
  task.spoken.push(text)
  addChatLine('bui', text)
  patchCard(task.id, { step: text })
}

function streamError(error: ActError): BackendError {
  return makeBackendError('internal', { detail: error.message, stage: error.stage })
}

const DEFAULT_SAMPLE_RATE = 24000

function noteAudio(task: ActTask, audio: ActAudio) {
  const key = sayKey(task.round, audio.index)
  if (audio.format !== AudioFormatPCM16) return task.voice.audio(key, audio.b64)
  const sampleRate = audio.sampleRate ?? DEFAULT_SAMPLE_RATE
  task.voice.part(key, { b64: audio.b64, sampleRate, last: audio.last === true })
}

type Seen = { end: ActEnd | null; error: BackendError | null; firstStepAt: number | null }

function traceRound(task: ActTask, seen: Seen, started: number) {
  const first = seen.firstStepAt === null ? 'none' : `${Math.round(seen.firstStepAt - started)}ms`
  const server = seen.end ? `, server first token ${seen.end.firstTokenMs}ms` : ''
  actTrace(
    task.id,
    'round',
    `${task.round} first step ${first}, all ${sinceMs(started)}ms${server}`,
  )
}

function noteEvent(
  task: ActTask,
  seen: Seen,
  event: ActStreamEvent,
  push: (step: ActStep) => void,
) {
  switch (event.event) {
    case 'act.step':
      seen.firstStepAt ??= performance.now()
      return push(event.data)
    case 'act.audio':
      return noteAudio(task, event.data)
    case 'act.error':
      if (event.data.stage !== ErrorStageTTS) seen.error = streamError(event.data)
      return
    case 'act.end':
      seen.end = event.data
  }
}

export async function runRound(task: ActTask, request: ActRequest): Promise<RoundResult> {
  const started = performance.now()
  const seen: Seen = { end: null, error: null, firstStepAt: null }
  const sequencer = createStepSequencer({
    run: (step) => runStep(task, step),
    voice: task.voice,
    keyOf: (say) => sayKey(task.round, say.index),
    onSay: (say) => noteSay(task, say),
    wait,
    now: () => performance.now(),
    isStopped: () => roundSignal(task).aborted,
  })
  const onEvent = (event: ActStreamEvent) =>
    noteEvent(task, seen, event, (step) => sequencer.push(step))
  const failure = await streamAct(request, onEvent, roundSignal(task))
  sequencer.close()
  const { log, terminal } = await sequencer.finished()
  task.done.push(...log)
  const note = terminal?.kind === 'next' ? noteLine(terminal) : null
  if (note) task.done.push(note)
  if (note) patchCard(task.id, { noted: cleanNote(note) })
  traceRound(task, seen, started)
  const error = failure ?? seen.error
  return { end: seen.end, terminal, failed: error !== null, error, log }
}
