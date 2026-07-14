import {
  BUI_CHAT_MESSAGE,
  BUI_CORRECT_MESSAGE,
  resolveAiAction,
  resolveAiCorrection,
} from '@/services/aiProviders'
import type { ChatMessageRequest, CorrectMessageRequest } from '@/services/aiProviders'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

chrome.runtime.onMessage.addListener((message: ChatMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CHAT_MESSAGE) return undefined
  resolveAiAction(message.text).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: CorrectMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CORRECT_MESSAGE) return undefined
  resolveAiCorrection(message.text).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: OpenUrlRequest) => {
  if (message?.type !== BUI_OPEN_URL_MESSAGE) return undefined
  chrome.tabs.create({ url: message.url })
  return undefined
})
