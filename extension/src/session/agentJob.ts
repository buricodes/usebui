import { valuesOf } from '@/lib/valuesOf'
import type { AgentName, JobStatus, TaskType } from '@/types/api/models.generated'

export type { AgentName }

export const AGENT_NAMES = valuesOf<AgentName>({
  Wren: true,
  Fig: true,
  Moss: true,
  Ash: true,
  Sable: true,
})

export type AgentJob = {
  jobId: number
  agentName: AgentName
  taskType: TaskType
  createdAt: number
  stage?: string
}

export type PendingJobStatus = JobStatus

const AGENT_JOB_MAX_AGE_MS = 30 * 60 * 1000

export function isAgentJobExpired(job: AgentJob): boolean {
  return Date.now() - job.createdAt > AGENT_JOB_MAX_AGE_MS
}
