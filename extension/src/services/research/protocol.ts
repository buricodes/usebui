import type { ResearchedPage } from '@/types/api/models.generated'

export type { ResearchedPage }

export const BUI_RESEARCH_MESSAGE = 'bui/research'
export const BUI_QUIET_RESEARCH_MESSAGE = 'bui/quiet-research'
export const BUI_QUIET_CANCEL_MESSAGE = 'bui/quiet-cancel'
export const BUI_TASK_WORKER_DONE_MESSAGE = 'bui/task-worker-done'

export type ResearchRequest = { type: typeof BUI_RESEARCH_MESSAGE; urls: string[] }

export type QuietResearchRequest = {
  type: typeof BUI_QUIET_RESEARCH_MESSAGE
  runId: string
  startUrl: string
  steps: string[]
  answerAfter?: string
}

export type QuietCancelRequest = { type: typeof BUI_QUIET_CANCEL_MESSAGE; runId: string }

export type QuietFinding = { goal: string; ending: string; page: ResearchedPage | null }

export type TaskWorkerDoneMessage = {
  type: typeof BUI_TASK_WORKER_DONE_MESSAGE
  ending: string
  page: ResearchedPage | null
}
