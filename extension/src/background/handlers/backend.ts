import { mapResult } from '@/lib/backendError'
import { BUI_FETCH_JOB_RESULT_MESSAGE } from '@/services/agentJobs/protocol'
import { BUI_HAS_SESSION_MESSAGE, BUI_PROFILE_MESSAGE } from '@/services/auth/protocol'
import type { HasSessionResponse } from '@/services/auth/protocol'
import {
  BUI_DECIDE_MESSAGE,
  BUI_FILL_PLAN_MESSAGE,
  BUI_GENERATE_CONTENT_MESSAGE,
  BUI_TASK_STEPS_MESSAGE,
} from '@/services/decide'
import type { DecideResult, FillPlanResponse, TaskStepsResponse } from '@/services/decide'
import { BUI_TRACE_MESSAGE } from '@/services/trace/protocol'
import { BUI_DELETE_MEMORY_MESSAGE, BUI_LIST_MEMORIES_MESSAGE } from '@/services/memories/protocol'
import type { MemoryList } from '@/types/api/models.generated'
import { fetchSpokenNotice, synthesizeSpeech } from '@/background/backend/speechClient'
import {
  arrayBufferToBase64,
  BUI_SIGNED_OUT_NOTICE_MESSAGE,
  BUI_SPEAK_MESSAGE,
} from '@/services/speech'
import { listen } from '@/messaging'
import { IS_DEVELOPMENT } from '@/lib/env'

import { backendJson } from '../backendFetch'
import { getSignedInProfile, hasClerkSession } from '../clerkAuth'

export function registerBackendHandlers() {
  listen(BUI_DECIDE_MESSAGE, (message) =>
    backendJson<DecideResult>('/api/v1/decide', { json: message }),
  )
  listen(BUI_GENERATE_CONTENT_MESSAGE, async (message) =>
    mapResult(
      await backendJson<{ value?: unknown }>('/api/v1/field-value', {
        json: message,
      }),
      (data) => data?.value,
    ),
  )
  listen(BUI_FILL_PLAN_MESSAGE, (message) =>
    backendJson<FillPlanResponse>('/api/v1/fill-plan', { json: message }),
  )
  listen(BUI_TASK_STEPS_MESSAGE, (message) =>
    backendJson<TaskStepsResponse>('/api/v1/task-steps', { json: message }),
  )
  if (IS_DEVELOPMENT) {
    listen(BUI_TRACE_MESSAGE, (message) => {
      void backendJson('/api/v1/trace', { json: message })
    })
  }
  listen(BUI_SIGNED_OUT_NOTICE_MESSAGE, async () =>
    mapResult(await fetchSpokenNotice('signed-out'), (speech) => ({
      audio: arrayBufferToBase64(speech.buffer),
      contentType: speech.contentType,
    })),
  )
  listen(BUI_SPEAK_MESSAGE, async (message) =>
    mapResult(await synthesizeSpeech(message.text), (speech) => ({
      audio: arrayBufferToBase64(speech.buffer),
      contentType: speech.contentType,
    })),
  )
  listen(BUI_HAS_SESSION_MESSAGE, async () => {
    const response: HasSessionResponse = { hasSession: await hasClerkSession() }
    return response
  })
  listen(BUI_PROFILE_MESSAGE, () => getSignedInProfile())
  listen(BUI_FETCH_JOB_RESULT_MESSAGE, (message) => backendJson(`/api/v1/jobs/${message.jobId}`))
  listen(BUI_LIST_MEMORIES_MESSAGE, () => backendJson<MemoryList>('/api/v1/memories'))
  listen(BUI_DELETE_MEMORY_MESSAGE, (message) =>
    backendJson(`/api/v1/memories/${message.id}`, { method: 'DELETE' }),
  )
}
