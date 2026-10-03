import { mapResult } from '@/lib/backendError'
import { BUI_FETCH_JOB_RESULT_MESSAGE } from '@/services/agentJobs/protocol'
import { BUI_HAS_SESSION_MESSAGE } from '@/services/auth/protocol'
import type { HasSessionResponse } from '@/services/auth/protocol'
import { BUI_DECIDE_MESSAGE, BUI_GENERATE_CONTENT_MESSAGE } from '@/services/decide'
import type { DecideResult } from '@/services/decide'
import { BUI_TRACE_MESSAGE } from '@/services/trace/protocol'
import { fetchSpokenNotice, synthesizeSpeech } from '@/background/backend/speechClient'
import {
  arrayBufferToBase64,
  BUI_SIGNED_OUT_NOTICE_MESSAGE,
  BUI_SPEAK_MESSAGE,
} from '@/services/speech'
import { listen } from '@/messaging'

import { backendJson } from '../backendFetch'
import { hasClerkSession } from '../clerkAuth'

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
  listen(BUI_TRACE_MESSAGE, (message) => {
    void backendJson('/api/v1/trace', { json: message })
  })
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
  listen(BUI_FETCH_JOB_RESULT_MESSAGE, (message) => backendJson(`/api/v1/jobs/${message.jobId}`))
}
