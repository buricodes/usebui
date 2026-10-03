import type { BackendError } from '@/lib/backendError'
import type { AgentJob } from '@/session/agentJob'

export const BUI_ADD_AGENT_JOB_MESSAGE = 'bui/add-agent-job'
export const BUI_LOAD_AGENT_JOBS_MESSAGE = 'bui/load-agent-jobs'
export const BUI_REMOVE_AGENT_JOB_MESSAGE = 'bui/remove-agent-job'
export const BUI_FETCH_JOB_RESULT_MESSAGE = 'bui/fetch-job-result'

export type AddAgentJobRequest = { type: typeof BUI_ADD_AGENT_JOB_MESSAGE; job: AgentJob }
export type LoadAgentJobsRequest = { type: typeof BUI_LOAD_AGENT_JOBS_MESSAGE }
export type RemoveAgentJobRequest = { type: typeof BUI_REMOVE_AGENT_JOB_MESSAGE; jobId: number }

export type JobPayload = {
  status?: string
  type?: string
  result?: Record<string, unknown>
  error?: string
  progress?: { stage?: unknown }
}

export type FetchJobResultRequest = {
  type: typeof BUI_FETCH_JOB_RESULT_MESSAGE
  jobId: number
}

export type FetchJobResultResponse =
  | {
      kind: 'succeeded'
      jobType: string
      result: Record<string, unknown>
    }
  | { kind: 'not-ready'; stage?: string }
  | { kind: 'failed'; error: string }
  | { kind: 'unauthorized' }
  | { kind: 'error'; error: BackendError }
