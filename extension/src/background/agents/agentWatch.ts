import { backendJson, backendResponse } from '@/background/backendFetch'
import { wait } from '@/lib/timing'
import type {
  AgentCall,
  AgentCallResult,
  AgentEvent,
  AgentJob,
  AgentJobList,
} from '@/types/api/models.generated'

import { notifyTab } from '@/messaging'
import { BUI_ACT_EVENT_MESSAGE } from '@/services/act/protocol'
import type { ActTabEvent } from '@/services/act/protocol'
import { actTrace } from '../act/actTrace'
import { speakPolitely } from '../act/actVoice'
import { appendImage, dismissCard, keepImages, patchCard, setCard } from '../act/cards'
import { keepAwake } from '../act/keepAwake'
import { iterateSseEvents } from '../backend/sseStream'
import { addChatLine } from '../chat/chatLog'
import {
  agentCardPatch,
  firstLine,
  isFinishedStatus,
  linkedPages,
  newAgentCard,
  samePage,
} from './agentCard'
import { finishJobTabs, showJobWindow } from './agentTabs'
import { capture } from '../analytics/posthog'
import { runBrowserOp } from './browserOps'
import type { BrowserArgs } from './browserOps'
import { checkInDue, checkInLine, newCheckIn, noteToldCheckIn, noteWaiting } from './checkIn'
import type { CheckIn } from './checkIn'

const RETRY_MS = 3000
const CHECK_IN_TICK_MS = 15_000
const MAX_FAILURES = 5
const SEEN_KEY = 'bui-agent-seen'
const EVENT_NAME = 'agent.event'

type StreamEnd = 'finished' | 'dropped'

const watched = new Map<string, AbortController>()
const labels = new Map<string, string>()
const handledCalls = new Set<string>()
const checkIns = new Map<string, CheckIn>()
let checkInTimer: ReturnType<typeof setInterval> | null = null

async function seenSeqs(): Promise<Record<string, number>> {
  const stored = await chrome.storage.session.get(SEEN_KEY).catch(() => ({}))
  return ((stored as Record<string, unknown>)[SEEN_KEY] as Record<string, number>) ?? {}
}

async function markSeen(jobId: string, seq: number) {
  const seen = await seenSeqs()
  await chrome.storage.session.set({ [SEEN_KEY]: { ...seen, [jobId]: seq } }).catch(() => undefined)
}

function parseAgentEvent(data: unknown): AgentEvent | null {
  if (typeof data !== 'object' || data === null) return null
  const event = data as AgentEvent
  return typeof event.kind === 'string' && typeof event.seq === 'number' ? event : null
}

function activeTabRelay(event: ActTabEvent) {
  void chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => {
    if (tab?.id !== undefined) notifyTab(tab.id, { type: BUI_ACT_EVENT_MESSAGE, ...event })
  })
}

function say(line: string) {
  if (!line) return
  addChatLine('bui', line)
  void speakPolitely(line, activeTabRelay)
}

function checkInOnHelpers() {
  const now = Date.now()
  for (const checkIn of checkIns.values()) {
    if (!checkInDue(checkIn, now)) continue
    noteToldCheckIn(checkIn, now)
    say(checkInLine(checkIn, now))
  }
}

function trackCheckIn(jobId: string, label: string, startedAt: number, waiting = false) {
  if (!checkIns.has(jobId)) checkIns.set(jobId, newCheckIn(label, startedAt, Date.now(), waiting))
  checkInTimer ??= setInterval(checkInOnHelpers, CHECK_IN_TICK_MS)
}

function forgetCheckIn(jobId: string) {
  checkIns.delete(jobId)
  if (checkIns.size > 0 || !checkInTimer) return
  clearInterval(checkInTimer)
  checkInTimer = null
}

function noteForCheckIn(jobId: string, event: AgentEvent) {
  const checkIn = checkIns.get(jobId)
  if (!checkIn) return
  if (event.kind === 'plan') checkIn.plan = event.plan ?? []
  if (event.kind === 'question') noteWaiting(checkIn, true, Date.now())
  if (event.kind === 'status') noteWaiting(checkIn, event.status === 'waiting', Date.now())
  if (isFinishedStatus(event)) forgetCheckIn(jobId)
}

async function answerCall(jobId: string, call: AgentCall, signal: AbortSignal) {
  if (handledCalls.has(call.id)) return
  handledCalls.add(call.id)
  const job = { id: jobId, signal }
  const started = performance.now()
  const outcome = await runBrowserOp(job, call.op, call.args as BrowserArgs).catch((error) => ({
    text: `The browser step failed: ${String(error)}`,
  }))
  const firstLine = outcome.text.split('\n')[0] ?? ''
  actTrace(jobId, 'browser', `${call.op} ${Math.round(performance.now() - started)}ms ${firstLine}`)
  const result: AgentCallResult = { callId: call.id, ...outcome }
  await backendResponse(`/api/v1/agents/${jobId}/results`, { json: result })
}

function keepCitedImages(jobId: string, report: string) {
  const links = linkedPages(report)
  keepImages(jobId, (image) => links.some((link) => samePage(link, image.url)))
}

function onEvent(jobId: string, event: AgentEvent, signal: AbortSignal) {
  if (event.kind === 'browser' && event.call) void answerCall(jobId, event.call, signal)
  if (event.kind === 'browser') return void markSeen(jobId, event.seq)
  if (event.kind === 'answer') keepCitedImages(jobId, event.text ?? '')
  noteForCheckIn(jobId, event)
  patchCard(jobId, agentCardPatch(event, Date.now()))
  void markSeen(jobId, event.seq)
  if (isFinishedStatus(event)) void finishJobTabs(jobId)
  for (const image of event.images ?? []) appendImage(jobId, image)
  if (event.kind === 'answer') say(firstLine(event.text ?? ''))
  if (event.kind === 'question' && event.question) {
    say(`Your ${labels.get(jobId) ?? ''} helper asks: ${event.question.text}`)
  }
}

async function readStream(jobId: string, after: number, signal: AbortSignal): Promise<StreamEnd> {
  const result = await backendResponse(`/api/v1/agents/${jobId}/events?after=${after}`, { signal })
  if (!result.ok || !result.data.body) return 'dropped'
  for await (const { event, data } of iterateSseEvents(result.data.body)) {
    if (event !== EVENT_NAME) continue
    const parsed = parseAgentEvent(data)
    if (!parsed) continue
    onEvent(jobId, parsed, signal)
    if (isFinishedStatus(parsed)) return 'finished'
  }
  return 'dropped'
}

async function follow(jobId: string, controller: AbortController) {
  keepAwake('agents', true)
  let failures = 0
  try {
    while (!controller.signal.aborted && failures < MAX_FAILURES) {
      const after = (await seenSeqs())[jobId] ?? 0
      const end = await readStream(jobId, after, controller.signal).catch(
        (): StreamEnd => 'dropped',
      )
      if (end === 'finished') return
      failures += 1
      await wait(RETRY_MS)
    }
  } finally {
    controller.abort()
    watched.delete(jobId)
    forgetCheckIn(jobId)
    keepAwake('agents', watched.size > 0)
  }
}

function startFollowing(jobId: string) {
  if (watched.has(jobId)) return
  const controller = new AbortController()
  watched.set(jobId, controller)
  void follow(jobId, controller)
}

export function watchAgent(jobId: string, label: string): void {
  labels.set(jobId, label)
  setCard(newAgentCard(jobId, label, Date.now()))
  trackCheckIn(jobId, label, Date.now())
  startFollowing(jobId)
}

export function wakeAgent(jobId: string): void {
  patchCard(jobId, { activity: 'acting', endedAt: undefined })
  trackCheckIn(jobId, labels.get(jobId) ?? 'your helper', Date.now())
  startFollowing(jobId)
}

function showJob(job: AgentJob) {
  labels.set(job.id, job.label)
  const card = newAgentCard(job.id, job.label, Date.parse(String(job.createdAt)) || Date.now())
  const planned = agentCardPatch({ seq: 0, kind: 'plan', plan: job.plan ?? [] }, Date.now())
  setCard({ ...card, plan: planned.plan, step: planned.step ?? '', question: job.question })
  patchCard(job.id, agentCardPatch({ seq: 0, kind: 'status', status: job.status }, Date.now()))
}

export async function resumeAgents(): Promise<void> {
  const result = await backendJson<AgentJobList>('/api/v1/agents')
  if (!result.ok) return
  for (const job of result.data.jobs) {
    if (job.status !== 'running' && job.status !== 'waiting') continue
    showJob(job)
    const startedAt = Date.parse(String(job.createdAt)) || Date.now()
    trackCheckIn(job.id, job.label, startedAt, job.status === 'waiting')
    startFollowing(job.id)
  }
}

export function isAgentCard(taskId: string): boolean {
  return labels.has(taskId)
}

export function agentCardAction(jobId: string, action: string, text?: string): void {
  void capture('helper_action', { action })
  if (action === 'stop') void backendResponse(`/api/v1/agents/${jobId}/cancel`, { method: 'POST' })
  if (action === 'show') void showJobWindow(jobId)
  if (action === 'answer' && text) {
    void backendResponse(`/api/v1/agents/${jobId}/tell`, { json: { text } })
  }
  if (action === 'dismiss') {
    watched.get(jobId)?.abort()
    labels.delete(jobId)
    dismissCard(jobId)
  }
}
