import {
  BUI_CHAT_MESSAGE,
  BUI_CORRECT_MESSAGE,
  resolveAiAction,
  resolveAiCorrection,
} from '@/services/aiProviders'
import type { ChatMessageRequest, CorrectMessageRequest } from '@/services/aiProviders'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'
import { arrayBufferToBase64, BUI_SPEAK_MESSAGE, synthesizeSpeech } from '@/services/tts'
import type { SpeakMessageRequest } from '@/services/tts'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

chrome.runtime.onMessage.addListener((message: ChatMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CHAT_MESSAGE) return undefined
  resolveAiAction(message.text, message.context, message.lastInteraction).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: CorrectMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CORRECT_MESSAGE) return undefined
  resolveAiCorrection(message.text).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: SpeakMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_SPEAK_MESSAGE) return undefined
  synthesizeSpeech(message.text).then((buffer) => {
    sendResponse(buffer ? arrayBufferToBase64(buffer) : null)
  })
  return true
})

chrome.runtime.onMessage.addListener((message: OpenUrlRequest) => {
  if (message?.type !== BUI_OPEN_URL_MESSAGE) return undefined
  chrome.tabs.create({ url: message.url })
  return undefined
})
