import { BUI_CHAT_MESSAGE, resolveAiAction } from '@/ai'
import type { ChatMessageRequest } from '@/ai'
import { BUI_HAS_SESSION_MESSAGE } from '@/services/auth/protocol'
import type { HasSessionRequest, HasSessionResponse } from '@/services/auth/protocol'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'
import {
  BUI_CLEAR_TASK_MESSAGE,
  BUI_LOAD_TASK_MESSAGE,
  BUI_SAVE_TASK_MESSAGE,
} from '@/services/tasks/protocol'
import type { ClearTaskRequest, LoadTaskRequest, SaveTaskRequest } from '@/services/tasks/protocol'
import {
  BUI_CLEAR_TEACH_MESSAGE,
  BUI_LOAD_TEACH_MESSAGE,
  BUI_SAVE_TEACH_MESSAGE,
} from '@/services/teach/protocol'
import type {
  ClearTeachRequest,
  LoadTeachRequest,
  SaveTeachRequest,
} from '@/services/teach/protocol'
import { BUI_LOAD_MEMORY_MESSAGE, BUI_SAVE_MEMORY_MESSAGE } from '@/services/memory/protocol'
import type { LoadMemoryRequest, SaveMemoryRequest } from '@/services/memory/protocol'
import {
  BUI_LOAD_PENDING_REPLY_MESSAGE,
  BUI_SAVE_PENDING_REPLY_MESSAGE,
} from '@/services/pendingReply/protocol'
import type {
  LoadPendingReplyRequest,
  SavePendingReplyRequest,
} from '@/services/pendingReply/protocol'
import { arrayBufferToBase64, BUI_SPEAK_MESSAGE, synthesizeSpeech } from '@/services/tts'
import type { SpeakMessageRequest } from '@/services/tts'
import { BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE, runTurn } from '@/services/turn'
import type { TurnMessageRequest } from '@/services/turn'
import { BUI_DECIDE_MESSAGE, BUI_GENERATE_CONTENT_MESSAGE } from '@/services/decide'
import type {
  DecideMessageRequest,
  DecideResult,
  GenerateContentMessageRequest,
} from '@/services/decide'
import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_FETCH_JOB_RESULT_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
} from '@/services/agentJobs/protocol'
import type {
  AddAgentJobRequest,
  FetchJobResultRequest,
  FetchJobResultResponse,
  LoadAgentJobsRequest,
  RemoveAgentJobRequest,
} from '@/services/agentJobs/protocol'
import { BUI_BACKEND_URL } from '@/lib/env'
import { getAuthHeaders, hasClerkSession, warmClerkClient } from '@/background/clerkAuth'
import { pushDebugLogs } from '@/lib/debugLog'
import { base64ToArrayBuffer } from '@/utils/audioEncoding'
import { addAgentJob, loadAgentJobs, removeAgentJob } from './agentJobStore'
import { registerAnnotateHandler } from './annotateCapture'
import { registerDiscoveryHandlers } from './discovery'
import { loadMemory, registerMemoryTabCleanup, saveMemory } from './conversationMemoryStore'
import {
  clearPendingReplyForTab,
  loadPendingReplyForTab,
  registerPendingReplyTabCleanup,
  savePendingReplyForTab,
} from './pendingReplyStore'
import { clearTask, loadTask, registerTabCleanup, saveTask } from './taskStore'
import { clearTeach, loadTeach, registerTeachTabCleanup, saveTeach } from './teachStore'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

warmClerkClient()

registerTabCleanup()
registerTeachTabCleanup()
registerMemoryTabCleanup()
registerPendingReplyTabCleanup()
registerAnnotateHandler()
registerDiscoveryHandlers()

chrome.runtime.onMessage.addListener((message: ChatMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_CHAT_MESSAGE) return undefined
  resolveAiAction(message.text, message.context, message.lastInteraction, message.plan).then(
    sendResponse,
  )
  return true
})

chrome.runtime.onMessage.addListener((message: DecideMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_DECIDE_MESSAGE) return undefined
  ;(async () => {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(await getAuthHeaders()),
      }
      const response = await fetch(`${BUI_BACKEND_URL}/api/v1/decide`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          context: message.context,
          userRequest: message.userRequest,
          plan: message.plan,
          lastInteraction: message.lastInteraction,
        }),
      })
      if (!response.ok) {
        pushDebugLogs([`[decide] request failed: HTTP ${response.status}`])
        sendResponse(null)
        return
      }
      const envelope = await response.json()
      sendResponse((envelope?.data as DecideResult | undefined) ?? null)
    } catch (error) {
      pushDebugLogs([
        `[decide] request failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      sendResponse(null)
    }
  })()
  return true
})

chrome.runtime.onMessage.addListener(
  (message: GenerateContentMessageRequest, _sender, sendResponse) => {
    if (message?.type !== BUI_GENERATE_CONTENT_MESSAGE) return undefined
    ;(async () => {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(await getAuthHeaders()),
        }
        const prompt = `Given this goal: "${message.goal}", what value should go in a form field labeled "${message.fieldLabel}"? Respond with just the value itself, nothing else — no quotes, no explanation.`
        const response = await fetch(`${BUI_BACKEND_URL}/api/v1/complete`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ provider: 'claude-api', message: prompt }),
        })
        if (!response.ok) {
          pushDebugLogs([`[generateContent] request failed: HTTP ${response.status}`])
          sendResponse('')
          return
        }
        const envelope = await response.json()
        const content = envelope?.data?.content
        sendResponse(typeof content === 'string' ? content.trim() : '')
      } catch (error) {
        pushDebugLogs([
          `[generateContent] request failed: ${error instanceof Error ? error.message : String(error)}`,
        ])
        sendResponse('')
      }
    })()
    return true
  },
)

chrome.runtime.onMessage.addListener((message: HasSessionRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_HAS_SESSION_MESSAGE) return undefined
  hasClerkSession().then((hasSession) => sendResponse({ hasSession } satisfies HasSessionResponse))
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

chrome.runtime.onMessage.addListener((message: AddAgentJobRequest) => {
  if (message?.type !== BUI_ADD_AGENT_JOB_MESSAGE) return undefined
  addAgentJob(message.job)
  return undefined
})

chrome.runtime.onMessage.addListener((message: LoadAgentJobsRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_LOAD_AGENT_JOBS_MESSAGE) return undefined
  loadAgentJobs().then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: RemoveAgentJobRequest) => {
  if (message?.type !== BUI_REMOVE_AGENT_JOB_MESSAGE) return undefined
  removeAgentJob(message.jobId)
  return undefined
})

chrome.runtime.onMessage.addListener((message: FetchJobResultRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_FETCH_JOB_RESULT_MESSAGE) return undefined
  ;(async () => {
    try {
      const headers = await getAuthHeaders()
      const response = await fetch(`${BUI_BACKEND_URL}/api/v1/jobs/${message.jobId}`, { headers })
      if (response.status === 401) {
        sendResponse({ kind: 'unauthorized' } satisfies FetchJobResultResponse)
        return
      }
      if (!response.ok) {
        pushDebugLogs([`[agentJobs] fetch result failed: HTTP ${response.status}`])
        sendResponse({ kind: 'error' } satisfies FetchJobResultResponse)
        return
      }

      const envelope = await response.json()
      const data = envelope?.data
      const deliveredAt: string | null = data?.deliveredAt ?? null

      if (data?.status === 'succeeded') {
        sendResponse({
          kind: 'succeeded',
          jobType: data.type,
          result: data.result,
          deliveredAt,
        } satisfies FetchJobResultResponse)
      } else if (data?.status === 'failed') {
        sendResponse({
          kind: 'failed',
          error: data.error,
          deliveredAt,
        } satisfies FetchJobResultResponse)
      } else {
        const stage = data?.progress?.stage
        sendResponse({
          kind: 'not-ready',
          stage: typeof stage === 'string' ? stage : undefined,
        } satisfies FetchJobResultResponse)
      }
    } catch (error) {
      pushDebugLogs([
        `[agentJobs] fetch result failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      sendResponse({ kind: 'error' } satisfies FetchJobResultResponse)
    }
  })()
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
  if (message.audio && message.contentType) {
    formData.set(
      'audio',
      new Blob([base64ToArrayBuffer(message.audio)], { type: message.contentType }),
    )
  }
  if (message.sttProvider) formData.set('sttProvider', message.sttProvider)
  formData.set('context', message.context)
  if (message.lastInteraction) formData.set('lastInteraction', message.lastInteraction)
  if (message.plan) formData.set('plan', message.plan)
  if (message.teachContext) formData.set('teachContext', message.teachContext)
  if (message.gestureCandidates) formData.set('gestureCandidates', message.gestureCandidates)
  if (message.historySummary) formData.set('historySummary', message.historySummary)
  if (message.recentTurns) formData.set('recentTurns', message.recentTurns)
  if (message.pendingReply) formData.set('pendingReply', message.pendingReply)
  if (message.proactive) formData.set('proactive', message.proactive)
  if (message.pendingJobId) formData.set('pendingJobId', message.pendingJobId)

  runTurn(formData, BUI_BACKEND_URL, relay, controller.signal).then((outcome) => {
    if (outcome.kind === 'network-error') relay('turn.network-error', {})
    else if (outcome.kind === 'unauthorized') relay('turn.unauthorized', {})
    else if (outcome.kind === 'malformed-request') relay('turn.malformed-request', {})
    else if (outcome.kind === 'server-error') relay('turn.server-error', {})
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

chrome.runtime.onMessage.addListener((message: SaveTeachRequest, sender, sendResponse) => {
  if (message?.type !== BUI_SAVE_TEACH_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  saveTeach(tabId, message.state).then(() => sendResponse(undefined))
  return true
})

chrome.runtime.onMessage.addListener((message: LoadTeachRequest, sender, sendResponse) => {
  if (message?.type !== BUI_LOAD_TEACH_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  loadTeach(tabId).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: ClearTeachRequest, sender, sendResponse) => {
  if (message?.type !== BUI_CLEAR_TEACH_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  clearTeach(tabId).then(() => sendResponse(undefined))
  return true
})

chrome.runtime.onMessage.addListener((message: SaveMemoryRequest, sender, sendResponse) => {
  if (message?.type !== BUI_SAVE_MEMORY_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  saveMemory(tabId, message.memory).then(() => sendResponse(undefined))
  return true
})

chrome.runtime.onMessage.addListener((message: LoadMemoryRequest, sender, sendResponse) => {
  if (message?.type !== BUI_LOAD_MEMORY_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  loadMemory(tabId).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: SavePendingReplyRequest, sender, sendResponse) => {
  if (message?.type !== BUI_SAVE_PENDING_REPLY_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  savePendingReplyForTab(tabId, message.pending).then(() => sendResponse(undefined))
  return true
})

chrome.runtime.onMessage.addListener((message: LoadPendingReplyRequest, sender, sendResponse) => {
  if (message?.type !== BUI_LOAD_PENDING_REPLY_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined
  loadPendingReplyForTab(tabId).then((pending) => {
    clearPendingReplyForTab(tabId).then(() => sendResponse(pending))
  })
  return true
})
