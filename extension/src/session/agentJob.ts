export const AGENT_NAMES = ['Wren', 'Fig', 'Moss', 'Ash', 'Sable'] as const
export type AgentName = (typeof AGENT_NAMES)[number]

export type AgentJob = {
  jobId: number
  agentName: AgentName
  taskType: string
  createdAt: number
  stage?: string
}

export type PendingJobStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled'

export type CompletedAgentJob = {
  agentName: AgentName
  jobId: number
  summary?: string
  error?: string
}

const AGENT_JOB_MAX_AGE_MS = 30 * 60 * 1000

export function isAgentJobExpired(job: AgentJob): boolean {
  return Date.now() - job.createdAt > AGENT_JOB_MAX_AGE_MS
}
