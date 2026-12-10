import { stepWorked } from '@/execution/fast/doneLog'
import { needsRealInput, webAddress } from '@/execution/fast/stepPlan'
import { wait } from '@/lib/timing'
import type { ActStep, AgentBrowserOp, BrowserContext } from '@/types/api/models.generated'

import { isHelperWindow } from './helperWindows'
import { captureHiddenTab, captureScreenshot } from '../act/screenshot'
import { holdAsFocused } from '../trustedInput/session'
import { captureTab, runStepInTab } from '../act/tabBridge'
import { appendImage } from '../act/cards'
import { pageHas } from './pageText'
import { closeJobTab, isStartPage, keepJobTab, openJobTab, ownerOf, ownsTab } from './agentTabs'

export type BrowserArgs = {
  op?: string
  tabId?: number
  url?: string
  ref?: string
  text?: string
  html?: string
  key?: string
  direction?: 'up' | 'down'
  gone?: boolean
  why?: string
  steps?: BrowserArgs[]
}

export type OpResult = { text: string; context?: BrowserContext; image?: string }

export type OpJob = { id: string; signal: AbortSignal }

type Op = (job: OpJob, args: BrowserArgs) => Promise<OpResult>

const SCROLL_PX = 600
const MAX_BATCH = 20
const WAIT_FOR_MS = 10_000
const WAIT_POLL_MS = 700
const LOAD_TIMEOUT_MS = 30_000
const LOAD_POLL_MS = 300

const STEP_KINDS: Record<string, (args: BrowserArgs) => ActStep | null> = {
  click: (args) => (args.ref ? { index: 0, kind: 'click', ref: args.ref } : null),
  fill: (args) =>
    args.ref ? { index: 0, kind: 'fill', ref: args.ref, value: args.text ?? '' } : null,
  press: (args) => (args.key ? { index: 0, kind: 'press', key: args.key, ref: args.ref } : null),
  type: (args) => (args.text ? { index: 0, kind: 'type', value: args.text, ref: args.ref } : null),
  paste: (args) =>
    args.html ? { index: 0, kind: 'paste', value: args.html, ref: args.ref } : null,
  scroll: (args) => ({
    index: 0,
    kind: 'scroll',
    ref: args.ref,
    dy: args.ref ? undefined : args.direction === 'up' ? -SCROLL_PX : SCROLL_PX,
  }),
}

function tabRefusal(job: OpJob, tabId: number | undefined): string | null {
  if (tabId === undefined) return 'A tabId from open is required.'
  if (ownsTab(job.id, tabId)) return null
  return ownerOf(tabId)
    ? 'This tab belongs to another running helper. Use your own tab.'
    : 'Act only in your own tabs: open the page in a tab of yours first.'
}

async function look(job: OpJob, tabId: number, previousUrl?: string): Promise<OpResult> {
  const capture = await captureTab(tabId, { previousUrl, awaitChange: false }, job.signal)
  if (!capture)
    return { text: `Tab ${tabId}: the page did not answer in time. Try a snapshot once more.` }
  const { context, image } = capture
  if (image && !isStartPage(job.id, context.url)) {
    appendImage(job.id, { src: image, title: context.title, url: context.url })
  }
  return { text: `Tab ${tabId}: ${capture.lastResult}`, context }
}

async function urlOf(tabId: number): Promise<string> {
  return (await chrome.tabs.get(tabId).catch(() => undefined))?.url ?? ''
}

async function runOne(job: OpJob, tabId: number, args: BrowserArgs): Promise<string> {
  if (args.op === 'back') {
    await chrome.tabs.goBack(tabId).catch(() => undefined)
    return 'ok'
  }
  if (args.op === 'wait_for') return waitFor(job, tabId, args)
  const step = STEP_KINDS[args.op ?? '']?.(args)
  if (!step) return `${args.op ?? 'that step'} needs its ref, key or text`
  const trusted = needsRealInput(step.kind) && (await holdAsFocused(tabId))
  return runStepInTab(tabId, { step, trusted, quiet: true }, job.signal)
}

type OwnedOp = (job: OpJob, tabId: number, args: BrowserArgs) => Promise<OpResult>

function owned(run: OwnedOp): Op {
  return (job, args) => {
    const refusal = tabRefusal(job, args.tabId)
    if (refusal || args.tabId === undefined) return Promise.resolve({ text: refusal ?? '' })
    return run(job, args.tabId, args)
  }
}

async function act(job: OpJob, tabId: number, args: BrowserArgs): Promise<OpResult> {
  const before = await urlOf(tabId)
  const outcome = await runOne(job, tabId, args)
  const after = await look(job, tabId, before)
  return { ...after, text: `${outcome}. ${after.text}` }
}

async function batch(job: OpJob, tabId: number, args: BrowserArgs): Promise<OpResult> {
  const steps = (args.steps ?? []).slice(0, MAX_BATCH)
  const before = await urlOf(tabId)
  const lines: string[] = []
  for (const [index, step] of steps.entries()) {
    const outcome = await runOne(job, tabId, step)
    lines.push(`Step ${index + 1} (${step.op}): ${outcome}`)
    if (!stepWorked(outcome)) {
      if (index + 1 < steps.length) lines.push(`Steps ${index + 2} to ${steps.length} did not run.`)
      break
    }
  }
  const after = await look(job, tabId, before)
  return { ...after, text: `${lines.join('\n')}\n${after.text}` }
}

async function waitFor(job: OpJob, tabId: number, args: BrowserArgs): Promise<string> {
  const text = args.text?.trim()
  if (!text) return 'wait_for needs text'
  const until = Date.now() + WAIT_FOR_MS
  while (Date.now() < until && !job.signal.aborted) {
    const capture = await captureTab(
      tabId,
      { previousUrl: undefined, awaitChange: false },
      job.signal,
    )
    if (capture && pageHas(capture.context, text) !== Boolean(args.gone)) return `Found: ${text}`
    await wait(WAIT_POLL_MS)
  }
  return `Waited 10 s, but "${text}" did not ${args.gone ? 'go' : 'appear'}. The page is at ${await urlOf(tabId)}`
}

async function loaded(job: OpJob, tabId: number): Promise<boolean> {
  const until = Date.now() + LOAD_TIMEOUT_MS
  while (Date.now() < until && !job.signal.aborted) {
    const tab = await chrome.tabs.get(tabId).catch(() => undefined)
    if (!tab) return false
    if (tab.status === 'complete') return true
    await wait(LOAD_POLL_MS)
  }
  return false
}

async function arrive(job: OpJob, tabId: number): Promise<OpResult> {
  const ready = await loaded(job, tabId)
  const page = await look(job, tabId)
  return ready ? page : { ...page, text: `${page.text} The page was still loading after 30 s.` }
}

async function open(job: OpJob, args: BrowserArgs): Promise<OpResult> {
  const url = webAddress(args.url)
  if (!url) return { text: 'Only http(s) pages can be opened.' }
  if (args.tabId !== undefined) {
    const refusal = tabRefusal(job, args.tabId)
    if (refusal) return { text: refusal }
    await chrome.tabs.update(args.tabId, { url })
    return arrive(job, args.tabId)
  }
  const tabId = await openJobTab(job.id, url)
  if (tabId === undefined) return { text: 'Could not open a tab.' }
  return arrive(job, tabId)
}

async function tabs(): Promise<OpResult> {
  const all = await chrome.tabs.query({ windowType: 'normal' }).catch(() => [])
  const focused = await chrome.windows.getLastFocused().catch(() => undefined)
  const lines = all
    .filter((tab) => tab.id !== undefined && !isHelperWindow(tab.windowId))
    .map((tab) => {
      const current = tab.active && tab.windowId === focused?.id ? ' (current)' : ''
      return `[${tab.id}] ${tab.title ?? ''} ${tab.url ?? ''}${current}`
    })
  return { text: lines.length > 0 ? `The user's tabs:\n${lines.join('\n')}` : 'No open tabs.' }
}

async function shotOf(job: OpJob, tabId: number) {
  const shown = await captureScreenshot(tabId)
  if (shown || !ownsTab(job.id, tabId)) return shown
  return captureHiddenTab(tabId)
}

async function screenshot(job: OpJob, args: BrowserArgs): Promise<OpResult> {
  if (args.tabId === undefined) return { text: 'A tabId is required.' }
  const shot = await shotOf(job, args.tabId)
  if (!shot) return { text: 'No picture: the tab is not drawn on screen. Use snapshot.' }
  return { text: `Tab ${args.tabId}: picture ${shot.width} x ${shot.height}.`, image: shot.b64 }
}

async function keep(job: OpJob, tabId: number, args: BrowserArgs): Promise<OpResult> {
  keepJobTab(job.id, tabId)
  return { text: `Tab ${tabId} stays open after the job (${args.why ?? 'result'}).` }
}

async function close(job: OpJob, tabId: number): Promise<OpResult> {
  await closeJobTab(job.id, tabId)
  return { text: `Closed tab ${tabId}.` }
}

const OPS: Record<AgentBrowserOp, Op> = {
  open,
  tabs,
  snapshot: (job, args) =>
    args.tabId === undefined
      ? Promise.resolve({ text: 'A tabId is required.' })
      : look(job, args.tabId),
  click: owned(act),
  fill: owned(act),
  press: owned(act),
  type: owned(act),
  paste: owned(act),
  scroll: owned(act),
  back: owned(act),
  wait_for: owned(act),
  batch: owned(batch),
  screenshot,
  keep: owned(keep),
  close: owned(close),
}

export function runBrowserOp(job: OpJob, op: AgentBrowserOp, args: BrowserArgs): Promise<OpResult> {
  const run = OPS[op] as Op | undefined
  return run
    ? run(job, { ...args, op })
    : Promise.resolve({ text: 'Unsupported browser operation.' })
}
