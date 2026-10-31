import { listen, listenFromTab } from '@/messaging'
import {
  BUI_QUIET_CANCEL_MESSAGE,
  BUI_QUIET_RESEARCH_MESSAGE,
  BUI_TASK_WORKER_DONE_MESSAGE,
} from '@/services/research/protocol'
import type {
  QuietFinding,
  QuietResearchRequest,
  TaskWorkerDoneMessage,
} from '@/services/research/protocol'
import type { DoingTask } from '@/session/doingTask'

import { withWorkerTab } from '../discovery/workerTabs'
import { saveTask } from '../stores/taskStore'

export const STEP_TIMEOUT_MS = 60_000
const MAX_AT_ONCE = 3
const MAX_STEPS = 6

const SITE_ONLY = "Use this site's own search box, links and pages, not a web search."

const runs = new Map<string, AbortController>()
const waiting = new Map<number, (done: TaskWorkerDoneMessage | null) => void>()

function taskFor(goal: string, index: number, request: QuietResearchRequest): DoingTask {
  return {
    taskId: `${request.runId}-${index + 1}`,
    userRequest: `${goal} ${SITE_ONLY}`,
    lastInteraction: undefined,
    iterationCount: 0,
    updatedAt: Date.now(),
    status: 'active',
    hostname: new URL(request.startUrl).hostname,
    userWords: goal,
    mode: 'quiet',
    answerAfter: request.answerAfter,
  }
}

function workerResult(tabId: number, signal: AbortSignal): Promise<TaskWorkerDoneMessage | null> {
  return new Promise((resolve) => {
    const finish = (done: TaskWorkerDoneMessage | null) => {
      clearTimeout(timer)
      waiting.delete(tabId)
      resolve(done)
    }
    const timer = setTimeout(() => finish(null), STEP_TIMEOUT_MS)
    waiting.set(tabId, finish)
    signal.addEventListener('abort', () => finish(null), { once: true })
  })
}

async function researchStep(
  goal: string,
  index: number,
  request: QuietResearchRequest,
  signal: AbortSignal,
): Promise<QuietFinding> {
  const done = await withWorkerTab('task', signal, async (tabId) => {
    await saveTask(tabId, taskFor(goal, index, request))
    const result = workerResult(tabId, signal)
    await chrome.tabs.update(tabId, { url: request.startUrl, muted: true })
    return result
  })
  return { goal, ending: done?.ending ?? 'timed-out', page: done?.page ?? null }
}

export async function inGroups<T, R>(
  items: T[],
  size: number,
  run: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  async function lane() {
    while (next < items.length) {
      const index = next++
      results[index] = await run(items[index]!, index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane))
  return results
}

export async function researchQuietly(request: QuietResearchRequest): Promise<QuietFinding[]> {
  const controller = new AbortController()
  runs.set(request.runId, controller)
  try {
    const steps = request.steps.slice(0, MAX_STEPS)
    return await inGroups(steps, MAX_AT_ONCE, (goal, index) =>
      researchStep(goal, index, request, controller.signal),
    )
  } finally {
    runs.delete(request.runId)
  }
}

export function registerQuietResearchHandlers() {
  listen(BUI_QUIET_RESEARCH_MESSAGE, (message, sender) =>
    sender.tab?.id === undefined ? undefined : researchQuietly(message),
  )
  listen(BUI_QUIET_CANCEL_MESSAGE, (message) => {
    runs.get(message.runId)?.abort()
  })
  listenFromTab(BUI_TASK_WORKER_DONE_MESSAGE, (message, tabId) => {
    waiting.get(tabId)?.(message)
    return undefined
  })
}
