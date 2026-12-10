import { notifyTab } from '@/messaging'
import { webAddress } from '@/execution/fast/stepPlan'
import { afterClose, canClose, followTab, listTabs } from '@/execution/fast/tabTracking'
import { BUI_ACT_EVENT_MESSAGE } from '@/services/act/protocol'
import type { ActTaskEnd } from '@/services/act/protocol'
import type { ActStep, ActTab } from '@/types/api/models.generated'

import { watchAgent, wakeAgent } from '../agents/agentWatch'
import { releaseDebugger } from '../trustedInput/session'
import { moveToTab } from './actTask'
import type { ActTask } from './actTask'

function leftTab(task: ActTask): ActTaskEnd {
  return { ending: 'done', transcript: task.transcript, spoken: [] }
}

async function followTo(task: ActTask, id: number) {
  const old = task.tabId
  moveToTab(task, followTab(task.trail, id))
  if (old === id) return
  notifyTab(old, { type: BUI_ACT_EVENT_MESSAGE, event: 'ended', ...leftTab(task) })
  await releaseDebugger(old)
}

export async function windowTabs(task: ActTask): Promise<ActTab[]> {
  const tabs = await chrome.tabs.query({ windowId: task.windowId }).catch(() => [])
  return listTabs(tabs, task.tabId)
}

export async function openNewTab(task: ActTask, step: ActStep): Promise<string> {
  const url = webAddress(step.url)
  if (!url) return 'refused: not a web address'
  const tab = await chrome.tabs.create({ url, active: true, windowId: task.windowId })
  if (tab.id === undefined) return 'could not open a tab'
  await followTo(task, tab.id)
  return 'ok, opened in a new tab'
}

export async function switchTab(task: ActTask, step: ActStep): Promise<string> {
  const id = step.tabId
  if (id === undefined) return 'no tab given'
  const tab = await chrome.tabs.get(id).catch(() => null)
  if (!tab) return 'no such tab'
  await chrome.tabs.update(id, { active: true })
  await followTo(task, id)
  return 'ok'
}

export async function closeTab(task: ActTask, step: ActStep): Promise<string> {
  const id = step.tabId ?? task.tabId
  const open = await chrome.tabs.query({ windowId: task.windowId })
  if (!canClose(open.length)) return 'refused: last tab in the window'
  const others = open.flatMap((tab) => (tab.id === undefined || tab.id === id ? [] : [tab.id]))
  const trail = afterClose(task.trail, id, others)
  if (!trail) return 'refused: no tab to go back to'
  const wasCurrent = id === task.tabId
  moveToTab(task, trail)
  await chrome.tabs.remove(id).catch(() => undefined)
  if (wasCurrent) await chrome.tabs.update(trail.current, { active: true })
  return 'ok'
}

export async function startAgent(_task: ActTask, step: ActStep): Promise<string> {
  if (!step.value) return step.text ?? 'not started'
  watchAgent(step.value, step.text ?? '')
  return `ok, helper ${step.value} started`
}

export async function stopAgent(_task: ActTask, step: ActStep): Promise<string> {
  return step.value ? 'ok, the helper stopped' : 'could not stop that helper'
}

export async function tellAgent(_task: ActTask, step: ActStep): Promise<string> {
  if (!step.value) return 'could not reach that helper'
  wakeAgent(step.value)
  return 'ok, the helper has it'
}
