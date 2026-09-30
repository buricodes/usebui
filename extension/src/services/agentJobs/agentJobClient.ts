import { describeException } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { requestFromBackground } from '@/lib/backgroundRequest'
import { pushDebugLogs } from '@/lib/debugLog'
import type { AgentJob } from '@/session/agentJob'

import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_FETCH_JOB_RESULT_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
  type FetchJobResultResponse,
} from './protocol'

export function addAgentJob(job: AgentJob): void {
  chrome.runtime.sendMessage({ type: BUI_ADD_AGENT_JOB_MESSAGE, job }).catch((error) => {
    pushDebugLogs([`[agentJobs] add failed: ${describeException(error)}`])
  })
}

export async function loadAgentJobs(): Promise<AgentJob[]> {
  try {
    const response = await chrome.runtime.sendMessage({ type: BUI_LOAD_AGENT_JOBS_MESSAGE })
    return (response as AgentJob[] | null) ?? []
  } catch (error) {
    pushDebugLogs([`[agentJobs] load failed: ${describeException(error)}`])
    return []
  }
}

export function removeAgentJob(jobId: number): void {
  chrome.runtime.sendMessage({ type: BUI_REMOVE_AGENT_JOB_MESSAGE, jobId }).catch((error) => {
    pushDebugLogs([`[agentJobs] remove failed: ${describeException(error)}`])
  })
}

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

export async function fetchJobResult(jobId: number): Promise<FetchJobResultResponse> {
  return toJobResultResponse(
    await requestFromBackground<JobPayload>({ type: BUI_FETCH_JOB_RESULT_MESSAGE, jobId }),
  )
}
