import type { CardActivity, TaskCard } from '@/execution/fast/taskCards'
import { hostOf } from '@/lib/hostOf'
import type {
  AgentBrowserOp,
  AgentCall,
  AgentEvent,
  AgentPlanStep,
  AgentStatus,
} from '@/types/api/models.generated'

const ACTIVITIES: Record<AgentStatus, CardActivity> = {
  running: 'acting',
  waiting: 'waiting',
  done: 'done',
  failed: 'failed',
  cancelled: 'stopped',
}

const FINISHED = new Set<AgentStatus>(['done', 'failed', 'cancelled'])

export function newAgentCard(jobId: string, label: string, now: number): TaskCard {
  return {
    taskId: jobId,
    tabId: -1,
    goal: label,
    step: '',
    rounds: 0,
    activity: 'thinking',
    background: true,
    startedAt: now,
  }
}

export function firstLine(text: string): string {
  return text.trim().split('\n')[0]?.trim() ?? ''
}

function currentStep(plan: AgentPlanStep[]): string {
  return plan.find((step) => step.status === 'in_progress')?.step ?? ''
}

const BROWSER_STEPS: Record<AgentBrowserOp, string> = {
  open: 'Opening a page',
  tabs: 'Checking your tabs',
  snapshot: 'Reading the page',
  click: 'Clicking',
  fill: 'Filling in a field',
  press: 'Pressing a key',
  type: 'Typing',
  paste: 'Pasting in the content',
  scroll: 'Scrolling',
  back: 'Going back',
  batch: 'Working on the page',
  wait_for: 'Waiting for the page',
  screenshot: 'Looking at the page',
  keep: 'Keeping a tab open',
  close: 'Closing a tab',
}

function browserStep(call: AgentCall | undefined): string {
  if (!call) return ''
  const host = call.op === 'open' ? hostOf(String(call.args.url ?? '')) : ''
  return host ? `Opening ${host}` : (BROWSER_STEPS[call.op] ?? '')
}

function statusPatch(status: AgentStatus, now: number): Partial<TaskCard> {
  const patch: Partial<TaskCard> = { activity: ACTIVITIES[status] }
  if (status !== 'waiting') patch.question = undefined
  if (FINISHED.has(status)) patch.endedAt = now
  return patch
}

const PATCHES: Record<AgentEvent['kind'], (event: AgentEvent, now: number) => Partial<TaskCard>> = {
  plan: (event) => {
    const plan = event.plan ?? []
    return { plan, step: currentStep(plan), activity: 'acting' }
  },
  progress: (event) => ({ step: event.text ?? '' }),
  question: (event) => ({
    question: event.question,
    step: event.question?.text ?? '',
    activity: 'waiting',
  }),
  answer: (event) => ({ summary: event.text ?? '', step: firstLine(event.text ?? '') }),
  error: (event) => ({ step: event.text ?? '' }),
  browser: (event) => {
    const step = browserStep(event.call)
    return step ? { step } : {}
  },
  status: (event, now) => (event.status ? statusPatch(event.status, now) : {}),
}

export function agentCardPatch(event: AgentEvent, now: number): Partial<TaskCard> {
  return PATCHES[event.kind](event, now)
}

export function isFinishedStatus(event: AgentEvent): boolean {
  return event.kind === 'status' && event.status !== undefined && FINISHED.has(event.status)
}

const REPORT_LINK = /\]\((https?:\/\/[^)\s]+)\)/g

function pageKey(link: string): { host: string; path: string } | null {
  try {
    const url = new URL(link)
    return { host: url.hostname.replace(/^www\./, ''), path: url.pathname.replace(/\/+$/, '') }
  } catch {
    return null
  }
}

export function linkedPages(report: string): string[] {
  return [...report.matchAll(REPORT_LINK)].map((match) => match[1] ?? '')
}

export function samePage(link: string, visited: string): boolean {
  const a = pageKey(link)
  const b = pageKey(visited)
  if (!a || !b || a.host !== b.host || !a.path || !b.path) return false
  const [short, long] = a.path.length <= b.path.length ? [a.path, b.path] : [b.path, a.path]
  return `${long}/`.includes(`${short}/`)
}
