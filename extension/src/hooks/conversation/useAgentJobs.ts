import { useEffect, useRef, useState } from 'react'

import {
  addAgentJob,
  fetchJobResult,
  loadAgentJobs,
  removeAgentJob,
} from '@/services/agentJobs/agentJobClient'
import type { AgentJob, AgentName } from '@/session/agentJob'
import type { PendingJobStatus, TaskType } from '@/types/api/models.generated'

const POLL_MS = 5000

type AgentJobCallbacks = {
  onUnauthorized: () => void
  onFinished: (job: AgentJob) => void
}

export function useAgentJobs({ onUnauthorized, onFinished }: AgentJobCallbacks) {
  const [activeJobs, setActiveJobs] = useState<AgentJob[]>([])
  const resolvedRef = useRef<Set<number>>(new Set())

  function claimResolution(jobId: number): boolean {
    if (resolvedRef.current.has(jobId)) return false
    resolvedRef.current.add(jobId)
    return true
  }

  function forget(jobId: number) {
    setActiveJobs((jobs) => jobs.filter((job) => job.jobId !== jobId))
    removeAgentJob(jobId)
  }

  function record(agentName: AgentName, jobId: number, taskType: TaskType) {
    const job: AgentJob = { agentName, jobId, taskType, createdAt: Date.now() }
    setActiveJobs((jobs) => [...jobs, job])
    addAgentJob(job)
  }

  function resolveFromTurn(pendingJob: PendingJobStatus | undefined) {
    if (!pendingJob || pendingJob.status === 'pending' || pendingJob.status === 'running') return
    if (claimResolution(pendingJob.jobId)) forget(pendingJob.jobId)
  }

  useEffect(() => {
    let cancelled = false

    void loadAgentJobs().then(async (jobs) => {
      if (jobs.length === 0 || cancelled) return

      const reconciled = await Promise.all(
        jobs.map(async (job) => ({ job, response: await fetchJobResult(job.jobId) })),
      )
      if (cancelled) return

      const stillActive: AgentJob[] = []
      const toAnnounce: AgentJob[] = []
      let sawUnauthorized = false

      for (const { job, response } of reconciled) {
        if (response.kind === 'not-ready') {
          stillActive.push({ ...job, stage: response.stage })
        } else if (response.kind === 'error') {
          stillActive.push(job)
        } else if (response.kind === 'unauthorized') {
          stillActive.push(job)
          sawUnauthorized = true
        } else if (claimResolution(job.jobId)) {
          removeAgentJob(job.jobId)
          toAnnounce.push(job)
        } else {
          removeAgentJob(job.jobId)
        }
      }

      setActiveJobs(stillActive)
      if (sawUnauthorized) onUnauthorized()
      if (toAnnounce[0]) onFinished(toAnnounce[0])
    })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (activeJobs.length === 0) return

    let cancelled = false
    const timer = setTimeout(() => void poll(), POLL_MS)

    async function poll() {
      const results = await Promise.all(
        activeJobs.map(async (job) => ({ job, response: await fetchJobResult(job.jobId) })),
      )
      if (cancelled) return

      const toAnnounce: AgentJob[] = []
      for (const { job, response } of results) {
        if (response.kind === 'succeeded' || response.kind === 'failed') {
          if (claimResolution(job.jobId)) toAnnounce.push(job)
          forget(job.jobId)
        } else if (response.kind === 'not-ready') {
          setActiveJobs((jobs) =>
            jobs.map((j) => (j.jobId === job.jobId ? { ...j, stage: response.stage } : j)),
          )
        } else if (response.kind === 'unauthorized') {
          onUnauthorized()
        }
      }

      if (toAnnounce[0]) onFinished(toAnnounce[0])
    }

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeJobs])

  return { activeJobs, record, resolveFromTurn }
}
