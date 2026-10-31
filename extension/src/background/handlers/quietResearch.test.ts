import { beforeEach, describe, expect, it, vi } from 'vitest'

import { BUI_TASK_WORKER_DONE_MESSAGE } from '@/services/research/protocol'
import type { QuietResearchRequest, TaskWorkerDoneMessage } from '@/services/research/protocol'

import {
  inGroups,
  registerQuietResearchHandlers,
  researchQuietly,
  STEP_TIMEOUT_MS,
} from './quietResearch'

const fromTab = vi.hoisted(() => new Map<string, (message: unknown, tabId: number) => unknown>())
const saved = vi.hoisted(() => new Map<number, { userRequest: string; mode?: string }>())
let nextTab = 100

vi.mock('@/messaging', () => ({
  listen: () => () => undefined,
  listenFromTab: (type: string, handle: (message: unknown, tabId: number) => unknown) => {
    fromTab.set(type, handle)
    return () => undefined
  },
}))
vi.mock('../stores/taskStore', () => ({
  saveTask: async (tabId: number, task: { userRequest: string; mode?: string }) => {
    saved.set(tabId, task)
  },
}))
vi.mock('../discovery/workerTabs', () => ({
  withWorkerTab: async (_kind: string, _signal: AbortSignal, work: (id: number) => unknown) =>
    work(nextTab++),
}))

const tabsUpdate = vi.fn(async () => undefined)

function request(steps: string[]): QuietResearchRequest {
  return {
    type: 'bui/quiet-research',
    runId: 'run',
    startUrl: 'https://steamdb.info/app/1091500/charts/',
    steps,
    answerAfter: 'say the lowest price of each',
  }
}

function finish(tabId: number, ending: string) {
  const done: TaskWorkerDoneMessage = {
    type: BUI_TASK_WORKER_DONE_MESSAGE,
    ending,
    page: { url: `https://steamdb.info/${tabId}`, title: `Page ${tabId}`, text: 'Lowest $9.99' },
  }
  fromTab.get(BUI_TASK_WORKER_DONE_MESSAGE)!(done, tabId)
}

beforeEach(() => {
  vi.useRealTimers()
  saved.clear()
  nextTab = 100
  tabsUpdate.mockReset()
  tabsUpdate.mockResolvedValue(undefined)
  vi.stubGlobal('chrome', { tabs: { update: tabsUpdate } })
  registerQuietResearchHandlers()
})

describe('inGroups', () => {
  it('runs at most the given number at once and keeps the order', async () => {
    let running = 0
    let most = 0
    const results = await inGroups([1, 2, 3, 4, 5], 3, async (item) => {
      running += 1
      most = Math.max(most, running)
      await new Promise((resolve) => setTimeout(resolve, 5))
      running -= 1
      return item * 10
    })
    expect(most).toBe(3)
    expect(results).toEqual([10, 20, 30, 40, 50])
  })
})

describe('researchQuietly', () => {
  it('opens each job in a hidden tab as a quiet task and collects what each one read', async () => {
    tabsUpdate.mockImplementation(async (...args: unknown[]) => {
      const tabId = args[0] as number
      setTimeout(() => finish(tabId, 'done'), 0)
      return undefined
    })
    const findings = await researchQuietly(request(['GTA V', 'Wukong']))
    expect(findings.map((finding) => finding.ending)).toEqual(['done', 'done'])
    expect(findings[0]!.page?.text).toBe('Lowest $9.99')
    expect([...saved.values()].map((task) => [task.userRequest, task.mode])).toEqual([
      ["GTA V Use this site's own search box, links and pages, not a web search.", 'quiet'],
      ["Wukong Use this site's own search box, links and pages, not a web search.", 'quiet'],
    ])
    expect(tabsUpdate).toHaveBeenCalledWith(100, {
      url: 'https://steamdb.info/app/1091500/charts/',
      muted: true,
    })
  })

  it('gives up on a hidden tab that never reports back', async () => {
    vi.useFakeTimers()
    const findings = researchQuietly(request(['GTA V']))
    await vi.advanceTimersByTimeAsync(STEP_TIMEOUT_MS)
    expect(await findings).toEqual([{ goal: 'GTA V', ending: 'timed-out', page: null }])
  })
})
