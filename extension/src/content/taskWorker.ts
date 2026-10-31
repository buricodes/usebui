import { extractPage } from '@/discovery/extractPage'
import { runJevContinuationLoop } from '@/execution/jevContinuationLoop'
import { plainActions, readStatusNear } from '@/execution/plainActions'
import { createStepExecutor } from '@/execution/stepExecutor'
import { notify } from '@/messaging'
import { BUI_TASK_WORKER_DONE_MESSAGE } from '@/services/research/protocol'
import { clearDoingTask, loadDoingTask, saveDoingTask } from '@/services/tasks/taskClient'
import { pageLoadedInteraction } from '@/session/lastInteraction'
import type { DoingTask } from '@/session/doingTask'
import { waitForSettle } from '@/verification/waitForSettle'

const MAX_PAGE_CHARS = 4000

function report(ending: string) {
  const snapshot = extractPage(document, location.href)
  notify({
    type: BUI_TASK_WORKER_DONE_MESSAGE,
    ending,
    page: {
      url: location.href,
      title: snapshot.title,
      text: snapshot.text.slice(0, MAX_PAGE_CHARS),
    },
  })
}

function carryOn(task: DoingTask) {
  return runJevContinuationLoop({
    taskId: task.taskId,
    userRequest: task.userRequest,
    userWords: task.userWords,
    values: task.values,
    mode: 'quiet',
    answerAfter: task.answerAfter,
    lastInteraction: task.pendingAction
      ? pageLoadedInteraction(task.userRequest, task.pendingAction)
      : task.lastInteraction,
    startIteration: task.iterationCount + (task.pendingAction ? 1 : 0),
    executeStep: createStepExecutor(plainActions),
    onStep: () => undefined,
    onCheckpoint: (checkpoint) => void saveDoingTask(checkpoint),
    readRelatedStatus: readStatusNear,
    signal: new AbortController().signal,
  })
}

export async function runTaskWorker() {
  const task = await loadDoingTask()
  if (!task || task.status !== 'active') {
    report('no-task')
    return
  }
  await clearDoingTask()
  await waitForSettle(location.href)
  const outcome = await carryOn(task)
  report(outcome.ending)
}
