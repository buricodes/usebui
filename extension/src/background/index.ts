import { BUI_CHAT_MESSAGE, BUI_CORRECT_MESSAGE, resolveAiAction, resolveAiCorrection } from '@/ai'
import type { ChatMessageRequest, CorrectMessageRequest } from '@/ai'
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
import { BUI_TRANSCRIBE_MESSAGE, transcribeAudio } from '@/services/voice'
import type { TranscribeMessageRequest } from '@/services/voice'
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

chrome.runtime.onMessage.addListener((message: CorrectMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CORRECT_MESSAGE) return undefined
  resolveAiCorrection(message.text).then(sendResponse)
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

chrome.runtime.onMessage.addListener((message: TranscribeMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_TRANSCRIBE_MESSAGE) return undefined
  transcribeAudio(message.audio, message.contentType, message.provider).then(sendResponse)
  return true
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
