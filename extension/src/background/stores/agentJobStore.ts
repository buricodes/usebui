import type { AgentJob } from '@/session/agentJob'
import { isAgentJobExpired } from '@/session/agentJob'
import { LOCAL_STORAGE_KEYS } from '@/const/storage'

const STORAGE_KEY = LOCAL_STORAGE_KEYS.agentJobs

export async function loadAgentJobs(): Promise<AgentJob[]> {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  const jobs = (stored[STORAGE_KEY] as AgentJob[] | undefined) ?? []
  return jobs.filter((job) => !isAgentJobExpired(job))
}

export async function addAgentJob(job: AgentJob): Promise<void> {
  const jobs = await loadAgentJobs()
  await chrome.storage.local.set({ [STORAGE_KEY]: [...jobs, job] })
}

export async function removeAgentJob(jobId: number): Promise<void> {
  const jobs = await loadAgentJobs()
  await chrome.storage.local.set({ [STORAGE_KEY]: jobs.filter((job) => job.jobId !== jobId) })
}
