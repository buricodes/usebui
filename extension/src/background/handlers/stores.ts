import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
} from '@/services/agentJobs/protocol'
import type {
  AddAgentJobRequest,
  LoadAgentJobsRequest,
  RemoveAgentJobRequest,
} from '@/services/agentJobs/protocol'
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
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import type { OpenUrlRequest } from '@/services/tabs/protocol'
import {
  BUI_CLEAR_TASK_MESSAGE,
  BUI_LOAD_TASK_MESSAGE,
  BUI_SAVE_TASK_MESSAGE,
} from '@/services/tasks/protocol'
import type { ClearTaskRequest, LoadTaskRequest, SaveTaskRequest } from '@/services/tasks/protocol'

import { onMessage, onTabMessage } from '../messaging'
import { addAgentJob, loadAgentJobs, removeAgentJob } from '../stores/agentJobStore'
import { loadMemory, saveMemory } from '../stores/conversationMemoryStore'
import {
  clearPendingReplyForTab,
  loadPendingReplyForTab,
  savePendingReplyForTab,
} from '../stores/pendingReplyStore'
import { clearTask, loadTask, saveTask } from '../stores/taskStore'

export function registerStoreHandlers() {
  onTabMessage<SaveTaskRequest>(BUI_SAVE_TASK_MESSAGE, (message, tabId) =>
    saveTask(tabId, message.task),
  )
  onTabMessage<LoadTaskRequest>(BUI_LOAD_TASK_MESSAGE, (_message, tabId) => loadTask(tabId))
  onTabMessage<ClearTaskRequest>(BUI_CLEAR_TASK_MESSAGE, (_message, tabId) => clearTask(tabId))
  onTabMessage<SaveMemoryRequest>(BUI_SAVE_MEMORY_MESSAGE, (message, tabId) =>
    saveMemory(tabId, message.memory),
  )
  onTabMessage<LoadMemoryRequest>(BUI_LOAD_MEMORY_MESSAGE, (_message, tabId) => loadMemory(tabId))
  onTabMessage<SavePendingReplyRequest>(BUI_SAVE_PENDING_REPLY_MESSAGE, (message, tabId) =>
    savePendingReplyForTab(tabId, message.pending),
  )
  onTabMessage<LoadPendingReplyRequest>(BUI_LOAD_PENDING_REPLY_MESSAGE, async (_message, tabId) => {
    const pending = await loadPendingReplyForTab(tabId)
    await clearPendingReplyForTab(tabId)
    return pending
  })

  onMessage<AddAgentJobRequest>(BUI_ADD_AGENT_JOB_MESSAGE, (message) => {
    addAgentJob(message.job)
  })
  onMessage<LoadAgentJobsRequest>(BUI_LOAD_AGENT_JOBS_MESSAGE, () => loadAgentJobs())
  onMessage<RemoveAgentJobRequest>(BUI_REMOVE_AGENT_JOB_MESSAGE, (message) => {
    removeAgentJob(message.jobId)
  })

  onMessage<OpenUrlRequest>(BUI_OPEN_URL_MESSAGE, (message, sender) => {
    const previousTabId = sender.tab?.id
    chrome.tabs.create({ url: message.url }, (newTab) => {
      if (!message.task || newTab.id === undefined) return
      saveTask(newTab.id, message.task)
      if (previousTabId !== undefined) clearTask(previousTabId)
    })
  })
}
