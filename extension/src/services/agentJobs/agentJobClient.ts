import { notify, trySend } from '@/messaging'
import { isRecord } from '@/lib/backendError'
import type { BackendResult } from '@/lib/backendError'
import { requestFromBackground } from '@/lib/backgroundRequest'
import type { AgentJob } from '@/session/agentJob'

import {
  BUI_ADD_AGENT_JOB_MESSAGE,
  BUI_FETCH_JOB_RESULT_MESSAGE,
  BUI_LOAD_AGENT_JOBS_MESSAGE,
  BUI_REMOVE_AGENT_JOB_MESSAGE,
  type FetchJobResultResponse,
  type JobStatusResponse,
} from './protocol'

export function addAgentJob(job: AgentJob): void {
  notify({ type: BUI_ADD_AGENT_JOB_MESSAGE, job })
}

export async function loadAgentJobs(): Promise<AgentJob[]> {
  return (await trySend({ type: BUI_LOAD_AGENT_JOBS_MESSAGE })) ?? []
}

export function removeAgentJob(jobId: number): void {
  notify({ type: BUI_REMOVE_AGENT_JOB_MESSAGE, jobId })
}

function toJobResultResponse(result: BackendResult<JobStatusResponse>): FetchJobResultResponse {
  if (!result.ok) {
    return result.error.reason === 'unauthorized'
      ? { kind: 'unauthorized' }
      : { kind: 'error', error: result.error }
  }
  const data = result.data
  if (data?.status === 'succeeded') {
    return {
      kind: 'succeeded',
      jobType: data.type,
      result: isRecord(data.result) ? data.result : {},
    }
  }
  if (data?.status === 'failed') return { kind: 'failed', error: data.error }
  const stage = isRecord(data?.progress) ? data.progress.stage : undefined
  return { kind: 'not-ready', stage: typeof stage === 'string' ? stage : undefined }
}

export async function fetchJobResult(jobId: number): Promise<FetchJobResultResponse> {
  return toJobResultResponse(
    await requestFromBackground({ type: BUI_FETCH_JOB_RESULT_MESSAGE, jobId }),
  )
}
