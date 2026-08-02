import { useState } from 'react'

import type { TaskState } from './taskState'

export function useSession() {
  const [taskState, setTaskState] = useState<TaskState | undefined>(undefined)

  function clearTask() {
    setTaskState(undefined)
  }

  return {
    taskState,
    lastInteraction: taskState?.lastInteraction,
    setTaskState,
    clearTask,
  }
}
