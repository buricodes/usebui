import { pushDebugLogs } from '@/lib/debugLog'
import type { AgentJob } from '@/session/agentJob'

import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_DELIVER_JOB_MESSAGE,
  BUI_FETCH_JOB_RESULT_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
  type FetchJobResultResponse,
} from './protocol'

export function addAgentJob(job: AgentJob): void {
  chrome.runtime.sendMessage({ type: BUI_ADD_AGENT_JOB_MESSAGE, job }).catch((error) => {
    pushDebugLogs([
      `[agentJobs] add failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  })
}

export async function loadAgentJobs(): Promise<AgentJob[]> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_AGENT_JOBS_MESSAGE })
    return (response as AgentJob[] | null) ?? []
  } catch (error) {
    pushDebugLogs([
      `[agentJobs] load failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return []
  }
}

export function removeAgentJob(jobId: number): void {
  chrome.runtime.sendMessage({ type: BUI_REMOVE_AGENT_JOB_MESSAGE, jobId }).catch((error) => {
    pushDebugLogs([
      `[agentJobs] remove failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  })
}

export async function fetchJobResult(jobId: number): Promise<FetchJobResultResponse> {
  try {
    const response = await chrome.runtime.sendMessage({
      type: BUI_FETCH_JOB_RESULT_MESSAGE,
      jobId,
    })
    return (response as FetchJobResultResponse | null) ?? { kind: 'error' }
  } catch (error) {
    pushDebugLogs([
      `[agentJobs] fetch result failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return { kind: 'error' }
  }
}

export function deliverJob(jobId: number): void {
  chrome.runtime.sendMessage({ type: BUI_DELIVER_JOB_MESSAGE, jobId }).catch((error) => {
    pushDebugLogs([
      `[agentJobs] deliver failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  })
}
