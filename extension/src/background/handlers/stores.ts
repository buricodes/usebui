import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
} from '@/services/agentJobs/protocol'
import {
  BUI_LIST_CONVERSATIONS_MESSAGE,
  BUI_SAVE_PANEL_MESSAGE,
} from '@/services/conversations/protocol'
import { BUI_LOAD_MEMORY_MESSAGE, BUI_SAVE_MEMORY_MESSAGE } from '@/services/memory/protocol'
import {
  BUI_LOAD_PENDING_REPLY_MESSAGE,
  BUI_SAVE_PENDING_REPLY_MESSAGE,
} from '@/services/pendingReply/protocol'
import { BUI_OPEN_URL_MESSAGE } from '@/services/tabs/protocol'
import {
  BUI_CLEAR_TASK_MESSAGE,
  BUI_LOAD_TASK_MESSAGE,
  BUI_SAVE_TASK_MESSAGE,
} from '@/services/tasks/protocol'
import { listen, listenFromTab } from '@/messaging'
import type { DoingTask } from '@/session/doingTask'

import { addAgentJob, loadAgentJobs, removeAgentJob } from '../stores/agentJobStore'
import { loadMemory, saveMemory } from '../stores/conversationMemoryStore'
import { listConversations, recordMemory, recordPanel } from '../stores/savedConversationStore'
import {
  clearPendingReplyForTab,
  loadPendingReplyForTab,
  savePendingReplyForTab,
} from '../stores/pendingReplyStore'
import { clearTask, loadTask, saveTask } from '../stores/taskStore'
import { isWorkerTab } from '../discovery/workerTabs'

async function openInSameTab(tabId: number, url: string, task?: DoingTask) {
  if (task) await saveTask(tabId, task)
  await chrome.tabs.update(tabId, { url })
}

export function registerStoreHandlers() {
  listenFromTab(BUI_SAVE_TASK_MESSAGE, (message, tabId) => saveTask(tabId, message.task))
  listenFromTab(BUI_LOAD_TASK_MESSAGE, (_message, tabId) => loadTask(tabId))
  listenFromTab(BUI_CLEAR_TASK_MESSAGE, (_message, tabId) => clearTask(tabId))
  listenFromTab(BUI_SAVE_MEMORY_MESSAGE, async (message, tabId) => {
    await saveMemory(tabId, message.memory)
    await recordMemory(tabId, message.memory)
  })
  listenFromTab(BUI_SAVE_PANEL_MESSAGE, (message, tabId) => recordPanel(tabId, message.panel))
  listenFromTab(BUI_LIST_CONVERSATIONS_MESSAGE, (_message, tabId) => listConversations(tabId))
  listenFromTab(BUI_LOAD_MEMORY_MESSAGE, (_message, tabId) => loadMemory(tabId))
  listenFromTab(BUI_SAVE_PENDING_REPLY_MESSAGE, (message, tabId) =>
    savePendingReplyForTab(tabId, message.pending),
  )
  listenFromTab(BUI_LOAD_PENDING_REPLY_MESSAGE, async (_message, tabId) => {
    const pending = await loadPendingReplyForTab(tabId)
    await clearPendingReplyForTab(tabId)
    return pending
  })

  listen(BUI_ADD_AGENT_JOB_MESSAGE, (message) => {
    void addAgentJob(message.job)
  })
  listen(BUI_LOAD_AGENT_JOBS_MESSAGE, () => loadAgentJobs())
  listen(BUI_REMOVE_AGENT_JOB_MESSAGE, (message) => {
    void removeAgentJob(message.jobId)
  })

  listen(BUI_OPEN_URL_MESSAGE, (message, sender) => {
    const previousTabId = sender.tab?.id
    if (previousTabId !== undefined && isWorkerTab(previousTabId)) {
      void openInSameTab(previousTabId, message.url, message.task)
      return
    }
    chrome.tabs.create({ url: message.url }, (newTab) => {
      if (!message.task || newTab.id === undefined) return
      void saveTask(newTab.id, message.task)
      if (previousTabId !== undefined) void clearTask(previousTabId)
    })
  })
}
