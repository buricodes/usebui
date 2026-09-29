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
import { hasClerkSession, warmClerkClient } from '@/background/clerkAuth'
import { describeException } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { addAgentJob, loadAgentJobs, removeAgentJob } from './stores/agentJobStore'
import { registerAnnotateHandler } from './annotateCapture'
import { backendJson } from './backendFetch'
import { registerDiscoveryHandlers } from './discovery'
import { registerLocateHandler } from './locate'
import { BUI_TRACE_MESSAGE } from '@/services/trace/protocol'
import type { TraceMessageRequest } from '@/services/trace/protocol'
import { loadMemory, registerMemoryTabCleanup, saveMemory } from './stores/conversationMemoryStore'
import {
  clearPendingReplyForTab,
  loadPendingReplyForTab,
  registerPendingReplyTabCleanup,
  savePendingReplyForTab,
} from './stores/pendingReplyStore'
import { clearTask, loadTask, registerTabCleanup, saveTask } from './stores/taskStore'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

warmClerkClient()

registerTabCleanup()
registerMemoryTabCleanup()
registerPendingReplyTabCleanup()
registerAnnotateHandler()
registerDiscoveryHandlers()
registerLocateHandler()

chrome.runtime.onMessage.addListener((message: DecideMessageRequest, _sender, sendResponse) => {
  if (message?.type !== BUI_DECIDE_MESSAGE) return undefined
  backendJson<DecideResult>('decide', '/api/v1/decide', {
    json: {
      context: message.context,
      userRequest: message.userRequest,
      userWords: message.userWords,
      plan: message.plan,
      lastInteraction: message.lastInteraction,
      focusRefs: message.focusRefs,
      selectedRefs: message.selectedRefs,
      taskId: message.taskId,
    },
  }).then(sendResponse)
  return true
})

chrome.runtime.onMessage.addListener((message: TraceMessageRequest) => {
  if (message?.type !== BUI_TRACE_MESSAGE) return undefined
  void backendJson('trace', '/api/v1/trace', {
    json: { taskId: message.taskId, event: message.event, text: message.text },
  })
  return undefined
})

chrome.runtime.onMessage.addListener(
  (message: GenerateContentMessageRequest, _sender, sendResponse) => {
    if (message?.type !== BUI_GENERATE_CONTENT_MESSAGE) return undefined
    backendJson<{ value?: unknown }>('field-value', '/api/v1/field-value', {
      json: {
        goal: message.goal,
        userWords: message.userWords,
        fieldLabel: message.fieldLabel,
        placeholder: message.placeholder,
        fieldKind: message.fieldKind,
        values: message.values,
      },
    }).then((result) =>
      sendResponse(
        result.ok
          ? {
              ok: true,
              data: typeof result.data?.value === 'string' ? result.data.value.trim() : '',
            }
          : result,
      ),
    )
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
  synthesizeSpeech(message.text).then((result) => {
    sendResponse(
      result.ok
        ? {
            ok: true,
            data: {
              audio: arrayBufferToBase64(result.data.buffer),
              contentType: result.data.contentType,
            },
          }
        : result,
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
  backendJson<JobPayload>('agentJobs', `/api/v1/jobs/${message.jobId}`).then((result) =>
    sendResponse(toJobResultResponse(result)),
  )
  return true
})

type JobPayload = {
  status?: string
  type?: string
  result?: Record<string, unknown>
  error?: string
  deliveredAt?: string | null
  progress?: { stage?: unknown }
}

function toJobResultResponse(result: BackendResult<JobPayload>): FetchJobResultResponse {
  if (!result.ok) {
    return result.error.reason === 'unauthorized'
      ? { kind: 'unauthorized' }
      : { kind: 'error', error: result.error }
  }
  const data = result.data
  const deliveredAt = data?.deliveredAt ?? null
  if (data?.status === 'succeeded') {
    return { kind: 'succeeded', jobType: data.type ?? '', result: data.result ?? {}, deliveredAt }
  }
  if (data?.status === 'failed') return { kind: 'failed', error: data.error ?? '', deliveredAt }
  const stage = data?.progress?.stage
  return { kind: 'not-ready', stage: typeof stage === 'string' ? stage : undefined }
}

let activeTurnController: AbortController | null = null

chrome.runtime.onMessage.addListener((message: TurnMessageRequest, sender) => {
  if (message?.type !== BUI_TURN_MESSAGE) return undefined
  const tabId = sender.tab?.id
  if (tabId === undefined) return undefined

  activeTurnController?.abort()
  const controller = new AbortController()
  activeTurnController = controller

  const relay = (event: string, data: unknown) => {
    chrome.tabs
      .sendMessage(tabId, { type: BUI_TURN_EVENT_MESSAGE, turnId: message.turnId, event, data })
      .catch((error) => pushDebugLogs([`[turn] relay to tab failed: ${describeException(error)}`]))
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
  if (message.gestureCandidates) formData.set('gestureCandidates', message.gestureCandidates)
  if (message.historySummary) formData.set('historySummary', message.historySummary)
  if (message.recentTurns) formData.set('recentTurns', message.recentTurns)
  if (message.pendingReply) formData.set('pendingReply', message.pendingReply)
  if (message.proactive) formData.set('proactive', message.proactive)
  if (message.pendingJobId) formData.set('pendingJobId', message.pendingJobId)

  runTurn(formData, relay, controller.signal).then((outcome) => {
    if (outcome.kind === 'failed' && outcome.error.reason !== 'cancelled') {
      relay('turn.failed', outcome.error)
    }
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
