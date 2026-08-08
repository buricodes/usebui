import { BUI_CHAT_MESSAGE, resolveAiAction } from '@/ai'
import type { ChatMessageRequest } from '@/ai'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'
import {
  BUI_CLEAR_TASK_MESSAGE,
  BUI_LOAD_TASK_MESSAGE,
  BUI_SAVE_TASK_MESSAGE,
} from '@/services/tasks/protocol'
import type { ClearTaskRequest, LoadTaskRequest, SaveTaskRequest } from '@/services/tasks/protocol'
import { arrayBufferToBase64, BUI_SPEAK_MESSAGE, synthesizeSpeech } from '@/services/tts'
import type { SpeakMessageRequest } from '@/services/tts'
import { BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE, runTurn } from '@/services/turn'
import type { TurnMessageRequest } from '@/services/turn'
import { BUI_BACKEND_URL } from '@/lib/env'
import { base64ToArrayBuffer } from '@/utils/audioEncoding'
import { clearTask, loadTask, registerTabCleanup, saveTask } from './taskStore'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

registerTabCleanup()

chrome.runtime.onMessage.addListener((message: ChatMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CHAT_MESSAGE) return undefined
  resolveAiAction(message.text, message.context, message.lastInteraction, message.plan).then(
    sendResponse,
  )
  return true
})

chrome.runtime.onMessage.addListener((message: SpeakMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_SPEAK_MESSAGE) return undefined
  synthesizeSpeech(message.text).then((speech) => {
    sendResponse(
      speech
        ? { audio: arrayBufferToBase64(speech.buffer), contentType: speech.contentType }
        : null,
    )
  })
  return true
})

let activeTurnController: AbortController | null = null

chrome.runtime.onMessage.addListener((message: TurnMessageRequest, sender) => {
  if (message?.type !== BUI_TURN_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined

  activeTurnController?.abort()
  const controller = new AbortController()
  activeTurnController = controller

  const relay = (event: string, data: unknown) => {
    chrome.tabs.sendMessage(tabId, {
      type: BUI_TURN_EVENT_MESSAGE,
      turnId: message.turnId,
      event,
      data,
    })
  }

  const formData = new FormData()
  formData.set(
    'audio',
    new Blob([base64ToArrayBuffer(message.audio)], { type: message.contentType }),
  )
  formData.set('sttProvider', message.sttProvider)
  formData.set('context', message.context)
  if (message.lastInteraction) formData.set('lastInteraction', message.lastInteraction)
  if (message.plan) formData.set('plan', message.plan)
  if (message.teachContext) formData.set('teachContext', message.teachContext)

  runTurn(formData, BUI_BACKEND_URL, relay, controller.signal).then((outcome) => {
    if (outcome.kind === 'stream-incomplete') relay('turn.incomplete', {})
  })

  return undefined
})

chrome.runtime.onMessage.addListener((message: OpenUrlRequest, sender) => {
  if (message?.type !== BUI_OPEN_URL_MESSAGE) return undefined
  const previousTabId = sender.tab?.id
  chrome.tabs.create({ url: message.url }, (newTab) => {
    if (!message.task || newTab.id === undefined) return
    saveTask(newTab.id, message.task)
    if (previousTabId !== undefined) clearTask(previousTabId)
  })
  return undefined
})

chrome.runtime.onMessage.addListener((message: SaveTaskRequest, sender, sendResponse) => {
  if (message?.type !== BUI_SAVE_TASK_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  saveTask(tabId, message.task).then(() => sendResponse(undefined))
  return true
})

chrome.runtime.onMessage.addListener((message: LoadTaskRequest, sender, sendResponse) => {
  if (message?.type !== BUI_LOAD_TASK_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  loadTask(tabId).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: ClearTaskRequest, sender, sendResponse) => {
  if (message?.type !== BUI_CLEAR_TASK_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  clearTask(tabId).then(() => sendResponse(undefined))
  return true
})
