import { makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { endedUnchanged } from '@/execution/fast/doneLog'
import { buildActRequest, nextGoal, nextMove } from '@/execution/fast/rounds'
import type { RoundInput } from '@/execution/fast/rounds'
import { OPEN_MS, openMove, waitsForUser } from '@/execution/fast/steering'
import type { Wake } from '@/execution/fast/steering'
import { oneOf } from '@/narration/oneOf'
import type { CardPage } from '@/execution/fast/taskCards'
import type { ActCapture, ActEnding, ActTaskEnd } from '@/services/act/protocol'

import { conversationIdFor } from '../stores/savedConversationStore'
import { releaseDebugger } from '../trustedInput/session'
import { actTrace, sinceMs } from './actTrace'
import { roundSignal } from './actTask'
import type { ActTask, RoundResult } from './actTask'
import { runRound } from './actRound'
import { speakLine } from './actVoice'
import { captureScreenshot } from './screenshot'
import { windowTabs } from './tabSteps'
import { appendImage, patchCard } from './cards'
import { captureTab } from './tabBridge'

type RoundStep = { kind: 'next' } | { kind: 'ended'; end: ActTaskEnd }

const NEXT: RoundStep = { kind: 'next' }
const LOST_PAGE = makeBackendError('internal', {
  message: 'I lost track of the page there. Mind asking me again?',
  detail: 'act capture failed',
})

function endOf(task: ActTask, ending: ActEnding, error?: BackendError): ActTaskEnd {
  return { ending, transcript: task.transcript, spoken: [...task.spoken], error }
}

function ended(task: ActTask, ending: ActEnding, error?: BackendError): RoundStep {
  return { kind: 'ended', end: endOf(task, ending, error) }
}

async function lookAgain(task: ActTask): Promise<RoundInput | null> {
  const started = performance.now()
  const signal = roundSignal(task)
  task.windowId = (await chrome.tabs.get(task.tabId).catch(() => undefined))?.windowId
  const look = { previousUrl: task.lastUrl, awaitChange: endedUnchanged(task.done) }
  const capture = await captureTab(task.tabId, look, signal)
  if (!capture || signal.aborted) return null
  const shotStarted = performance.now()
  const screenshot = await captureScreenshot(task.tabId)
  const shot = screenshot
    ? `${screenshot.width}px ${Math.round(screenshot.b64.length / 1024)}KB`
    : 'none'
  actTrace(
    task.id,
    'look',
    `round ${task.round} settle ${capture.settleMs}ms${look.awaitChange ? ' awaiting a change' : ''}, screenshot ${sinceMs(shotStarted)}ms ${shot}, look ${sinceMs(started)}ms`,
  )
  task.lastUrl = capture.context.url
  if (task.background && capture.image && capture.context.url !== task.startUrl) {
    appendImage(task.id, {
      src: capture.image,
      title: capture.context.title,
      url: capture.context.url,
    })
  }
  patchCard(task.id, { page: pageOf(capture) })
  task.lastTitle = capture.context.title
  task.shot = screenshot && { width: screenshot.width, height: screenshot.height }
  const steer = task.steer
  task.steer = undefined
  const base = { ...task, context: capture.context, lastResult: capture.lastResult, steer }
  return { ...base, screenshot: screenshot?.b64, shot: task.shot, tabs: await windowTabs(task) }
}

function pageOf(capture: ActCapture): CardPage {
  const { url, title } = capture.context
  return { title, host: url ? new URL(url).hostname.replace(/^www\./, '') : '' }
}

function speakCapped(task: ActTask): Promise<void> {
  const line = oneOf(
    "I've been at this a while, so I'll stop here.",
    "That's as far as I can take it for now.",
  )
  task.spoken.push(line)
  if (task.background) return Promise.resolve()
  return speakLine(task.voice, `${task.round}:capped`, line)
}

function waitForWake(task: ActTask): Promise<Wake | null> {
  const early = task.earlyWake
  task.earlyWake = undefined
  if (early) return Promise.resolve(early)
  return new Promise((resolve) => {
    const done = (wake: Wake | null) => {
      clearTimeout(timer)
      task.wake = undefined
      resolve(wake)
    }
    const timer = setTimeout(() => done(null), OPEN_MS)
    task.wake = done
    task.controller.signal.addEventListener('abort', () => done(null), { once: true })
  })
}

async function waitForUser(task: ActTask): Promise<RoundStep> {
  task.phase = 'waiting'
  task.relay({ event: 'phase', phase: 'waiting' })
  task.pause = undefined
  patchCard(task.id, { activity: 'waiting' })
  await releaseDebugger(task.tabId)
  actTrace(task.id, 'open', `waiting up to ${OPEN_MS / 1000}s for the user`)
  const move = openMove(await waitForWake(task))
  if (task.awaitingTarget) task.relay({ event: 'clear-target' })
  task.awaitingTarget = false
  if (move === 'end') return ended(task, 'done')
  task.steer = move.steer
  task.round += 1
  return NEXT
}

function interrupted(task: ActTask): Promise<RoundStep> | RoundStep | null {
  if (task.pendingSteer !== undefined) {
    task.steer = task.pendingSteer
    task.pendingSteer = undefined
    task.round += 1
    return NEXT
  }
  return task.pause ? waitForUser(task) : null
}

function summaryOf(outcome: RoundResult): string | undefined {
  const done = outcome.terminal?.kind === 'done' ? outcome.terminal.text : undefined
  return outcome.end?.summary || done || undefined
}

async function afterRound(task: ActTask, outcome: RoundResult): Promise<RoundStep> {
  if (outcome.error) return ended(task, 'failed', outcome.error)
  task.summary = summaryOf(outcome) ?? task.summary
  task.goal = nextGoal(task.goal || task.transcript, outcome.end, outcome.terminal)
  const move = nextMove(outcome, task.round)
  if (move === 'handoff') {
    const request = outcome.terminal?.value?.trim()
    const end = { ...endOf(task, 'handoff'), handoff: outcome.terminal?.text }
    return { kind: 'ended', end: request ? { ...end, transcript: request } : end }
  }
  if (waitsForUser(task.awaitingTarget, outcome.log)) return waitForUser(task)
  if (move === 'continue') {
    task.round += 1
    return NEXT
  }
  if (move === 'capped') await speakCapped(task)
  return ended(task, move === 'capped' ? 'capped' : 'done')
}

async function playRound(task: ActTask): Promise<RoundStep> {
  task.roundController = new AbortController()
  task.phase = 'running'
  task.relay({ event: 'phase', phase: 'running' })
  task.relay({ event: 'round' })
  patchCard(task.id, { rounds: task.round + 1, activity: 'thinking' })
  const input = await lookAgain(task)
  const steered = interrupted(task)
  if (steered) return steered
  if (!input) return ended(task, 'failed', LOST_PAGE)
  const outcome = await runRound(task, buildActRequest(input))
  return interrupted(task) ?? afterRound(task, outcome)
}

async function runRounds(task: ActTask): Promise<ActTaskEnd> {
  for (;;) {
    const step = await playRound(task)
    if (task.controller.signal.aborted) return endOf(task, 'aborted')
    if (step.kind === 'ended') return step.end
  }
}

export async function runActTask(task: ActTask): Promise<ActTaskEnd> {
  const started = performance.now()
  task.sessionId = task.background ? task.id : await conversationIdFor(task.tabId)
  try {
    return await runRounds(task)
  } finally {
    await releaseDebugger(task.tabId)
    actTrace(task.id, 'task', `${task.round + 1} rounds in ${sinceMs(started)}ms`)
  }
}
