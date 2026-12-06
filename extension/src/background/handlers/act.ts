import { listenFromTab } from '@/messaging'
import { joinSteers, routeStart } from '@/execution/fast/steering'
import type { Pause } from '@/execution/fast/steering'
import { narrateTakeover } from '@/narration/narrateFastStop'
import {
  BUI_ACT_ABORT_MESSAGE,
  BUI_ACT_CARD_ACTION_MESSAGE,
  BUI_ACT_CARDS_REQUEST_MESSAGE,
  BUI_ACT_PAUSE_MESSAGE,
  BUI_ACT_START_MESSAGE,
  BUI_ACT_TARGET_CLICK_MESSAGE,
} from '@/services/act/protocol'
import type { ActStartRequest, CardAction } from '@/services/act/protocol'

import { expectNavigation, interruptRound, wakeTask } from '../act/actTask'
import { addChatLine } from '../chat/chatLog'
import type { ActTask } from '../act/actTask'
import { actTrace } from '../act/actTrace'
import { registerClipEnds, speakLine } from '../act/actVoice'
import { currentCards, dismissCard, registerCardRefresh } from '../act/cards'
import { foregroundTask, taskById, taskOnTab } from '../act/registry'
import { allowHelperFocus, guardHelperFocus } from '../act/helperFocus'
import { sayStopped, startTask, stopTask } from '../act/taskLife'
import { isHelperWindow } from '../agents/helperWindows'
import { agentCardAction, isAgentCard, resumeAgents } from '../agents/agentWatch'

function steerTask(task: ActTask, words: string) {
  actTrace(task.id, 'steer', words)
  if (task.phase === 'waiting') return wakeTask(task, { kind: 'steer', words })
  task.pendingSteer = joinSteers(task.pendingSteer, words)
  interruptRound(task)
}

function pauseTask(task: ActTask, pause: Pause) {
  task.voice.interrupt()
  if (task.phase === 'waiting') return
  actTrace(task.id, 'pause', pause)
  task.pause = pause
  task.roundController.abort()
  if (pause === 'takeover') void speakLine(task.voice, `${task.round}:takeover`, narrateTakeover())
}

function targetClicked(task: ActTask, hit: boolean) {
  if (!task.awaitingTarget) return
  if (hit) expectNavigation(task)
  wakeTask(task, { kind: hit ? 'hit' : 'miss' })
}

function onStart(message: ActStartRequest, tabId: number) {
  addChatLine('user', message.transcript)
  const live = taskOnTab(tabId)
  if (routeStart(live !== undefined, message.transcript) === 'steer' && live) {
    return steerTask(live, message.transcript)
  }
  const previous = foregroundTask()
  if (previous) stopTask(previous, 'a new task started')
  const { transcript, recentTurns, gestures, activity, device } = message
  void startTask({ transcript, recentTurns, gestures, activity, device, tabId })
}

function stopByUser(task: ActTask) {
  stopTask(task, 'stopped by the user')
  sayStopped(task.tabId)
}

async function showTab(task: ActTask) {
  allowHelperFocus()
  await chrome.tabs.update(task.tabId, { active: true }).catch(() => undefined)
  if (task.windowId !== undefined) await chrome.windows.update(task.windowId, { focused: true })
}

function onCardAction(taskId: string, action: CardAction, text?: string) {
  if (isAgentCard(taskId)) return agentCardAction(taskId, action, text)
  const task = taskById(taskId)
  if (action === 'dismiss' || !task) return dismissCard(taskId)
  if (action === 'stop') return stopByUser(task)
  void showTab(task)
}

function withoutHash(url: string | undefined): string {
  return url?.split('#')[0] ?? ''
}

function watchUserNavigation(tabId: number, change: chrome.tabs.OnUpdatedInfo) {
  const task = taskOnTab(tabId)
  if (!task || task.phase === 'waiting' || change.status !== 'loading' || !change.url) return
  if (Date.now() < task.expectNavigationUntil) return
  if (withoutHash(change.url) === withoutHash(task.lastUrl)) return
  stopTask(task, `the user went to ${change.url}`)
}

function onTabClosed(tabId: number) {
  for (let task = taskOnTab(tabId); task; task = taskOnTab(tabId)) stopTask(task, 'tab closed')
}

function withTask(tabId: number, act: (task: ActTask) => void) {
  const task = taskOnTab(tabId)
  if (task) act(task)
}

export function registerActHandlers() {
  guardHelperFocus(isHelperWindow)
  chrome.tabs.onRemoved.addListener(onTabClosed)
  chrome.tabs.onUpdated.addListener(watchUserNavigation)
  registerClipEnds()
  registerCardRefresh()
  void resumeAgents()
  listenFromTab(BUI_ACT_START_MESSAGE, (message, tabId) => {
    onStart(message, tabId)
    return true
  })
  listenFromTab(BUI_ACT_PAUSE_MESSAGE, (message, tabId) =>
    withTask(tabId, (task) => pauseTask(task, message.reason)),
  )
  listenFromTab(BUI_ACT_TARGET_CLICK_MESSAGE, (message, tabId) =>
    withTask(tabId, (task) => targetClicked(task, message.hit)),
  )
  listenFromTab(BUI_ACT_ABORT_MESSAGE, (_message, tabId) => withTask(tabId, stopByUser))
  listenFromTab(BUI_ACT_CARDS_REQUEST_MESSAGE, () => currentCards())
  listenFromTab(BUI_ACT_CARD_ACTION_MESSAGE, (message) =>
    onCardAction(message.taskId, message.action, message.text),
  )
}
