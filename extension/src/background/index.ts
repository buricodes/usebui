import { requestGeminiAction } from '@/services/geminiAi/geminiRequest'
import { BUI_RESOLVE_MESSAGE } from '@/services/geminiAi/protocol'
import type { ResolveActionRequest } from '@/services/geminiAi/protocol'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

chrome.runtime.onMessage.addListener((message: ResolveActionRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_RESOLVE_MESSAGE) return undefined

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY
  if (!apiKey) {
    sendResponse(null)
    return undefined
  }

  requestGeminiAction(message.text, apiKey).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: OpenUrlRequest) => {
  if (message?.type !== BUI_OPEN_URL_MESSAGE) return undefined
  chrome.tabs.create({ url: message.url })
  return undefined
})
