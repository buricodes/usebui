import {
  forgetHelperWindow,
  isHelperWindow,
  openHelperWindow,
  rememberHelperWindow,
} from './helperWindows'
import { noteHelperMove } from '../act/helperFocus'
import { patchCard } from '../act/cards'
import { releaseDebugger } from '../trustedInput/session'

type JobTabs = {
  windowId?: number
  startUrl?: string
  tabs: Set<number>
  kept: Set<number>
}

const jobs = new Map<string, JobTabs>()
const owners = new Map<number, string>()

function jobTabs(jobId: string): JobTabs {
  let job = jobs.get(jobId)
  if (!job) {
    job = { tabs: new Set(), kept: new Set() }
    jobs.set(jobId, job)
  }
  return job
}

export function ownerOf(tabId: number): string | undefined {
  return owners.get(tabId)
}

export function ownsTab(jobId: string, tabId: number): boolean {
  return owners.get(tabId) === jobId
}

async function userWindowId(): Promise<number | undefined> {
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => [])
  const focused = windows.find((window) => window.focused && !isHelperWindow(window.id ?? -1))
  return (focused ?? windows.find((window) => !isHelperWindow(window.id ?? -1)))?.id
}

function claim(job: JobTabs, jobId: string, tabId: number) {
  job.tabs.add(tabId)
  owners.set(tabId, jobId)
}

async function openInJobWindow(job: JobTabs, url: string): Promise<chrome.tabs.Tab | undefined> {
  noteHelperMove()
  if (job.windowId !== undefined) {
    const tab = await chrome.tabs
      .create({ url, windowId: job.windowId, active: true })
      .catch(() => undefined)
    if (tab) return tab
  }
  return openHelperWindow(await userWindowId(), url)
}

export async function openJobTab(jobId: string, url: string): Promise<number | undefined> {
  const job = jobTabs(jobId)
  job.startUrl ??= url
  const tab = await openInJobWindow(job, url)
  if (tab?.id === undefined || tab.windowId === undefined) return undefined
  if (job.windowId !== tab.windowId) {
    job.windowId = tab.windowId
    rememberHelperWindow(jobId, tab.windowId)
  }
  claim(job, jobId, tab.id)
  patchCard(jobId, { tabId: tab.id })
  return tab.id
}

export function isStartPage(jobId: string, url: string): boolean {
  return jobs.get(jobId)?.startUrl === url
}

export function keepJobTab(jobId: string, tabId: number): void {
  jobs.get(jobId)?.kept.add(tabId)
}

export async function closeJobTab(jobId: string, tabId: number): Promise<void> {
  const job = jobs.get(jobId)
  job?.tabs.delete(tabId)
  job?.kept.delete(tabId)
  owners.delete(tabId)
  await releaseDebugger(tabId)
  await chrome.tabs.remove(tabId).catch(() => undefined)
}

async function moveKeptTabs(job: JobTabs) {
  const kept = [...job.kept].filter((tabId) => job.tabs.has(tabId))
  const target = await userWindowId()
  if (kept.length === 0 || target === undefined) return
  noteHelperMove()
  await chrome.tabs.move(kept, { windowId: target, index: -1 }).catch(() => undefined)
}

export async function finishJobTabs(jobId: string): Promise<void> {
  const job = jobs.get(jobId)
  if (!job) return
  jobs.delete(jobId)
  await Promise.all([...job.tabs].map(releaseDebugger))
  await moveKeptTabs(job)
  for (const tabId of job.tabs) owners.delete(tabId)
  forgetHelperWindow(jobId)
  if (job.windowId !== undefined) await chrome.windows.remove(job.windowId).catch(() => undefined)
}

export async function showJobWindow(jobId: string): Promise<void> {
  const windowId = jobs.get(jobId)?.windowId
  if (windowId !== undefined) await chrome.windows.update(windowId, { focused: true })
}
