import { BUI_CAPTURE_PAGE_MESSAGE } from '@/devtools/captureProtocol'
import type { CapturePageRequest } from '@/devtools/captureProtocol'
import { mapResult } from '@/lib/backendError'
import { BUI_FETCH_JOB_RESULT_MESSAGE } from '@/services/agentJobs/protocol'
import type { FetchJobResultRequest } from '@/services/agentJobs/protocol'
import { BUI_HAS_SESSION_MESSAGE } from '@/services/auth/protocol'
import type { HasSessionRequest, HasSessionResponse } from '@/services/auth/protocol'
import { BUI_DECIDE_MESSAGE, BUI_GENERATE_CONTENT_MESSAGE } from '@/services/decide'
import type {
  DecideMessageRequest,
  DecideResult,
  GenerateContentMessageRequest,
} from '@/services/decide'
import { BUI_TRACE_MESSAGE } from '@/services/trace/protocol'
import type { TraceMessageRequest } from '@/services/trace/protocol'
import { arrayBufferToBase64, BUI_SPEAK_MESSAGE, synthesizeSpeech } from '@/services/tts'
import type { SpeakMessageRequest } from '@/services/tts'

import { backendJson } from '../backendFetch'
import { hasClerkSession } from '../clerkAuth'
import { onMessage } from '../messaging'
import { capturePageToCorpus } from '../pageCapture'

export function registerBackendHandlers() {
  onMessage<DecideMessageRequest>(BUI_DECIDE_MESSAGE, (message) =>
    backendJson<DecideResult>('decide', '/api/v1/decide', { json: message }),
  )
  onMessage<GenerateContentMessageRequest>(BUI_GENERATE_CONTENT_MESSAGE, async (message) =>
    mapResult(
      await backendJson<{ value?: unknown }>('field-value', '/api/v1/field-value', {
        json: message,
      }),
      (data) => data?.value,
    ),
  )
  onMessage<TraceMessageRequest>(BUI_TRACE_MESSAGE, (message) => {
    void backendJson('trace', '/api/v1/trace', { json: message })
  })
  onMessage<SpeakMessageRequest>(BUI_SPEAK_MESSAGE, async (message) =>
    mapResult(await synthesizeSpeech(message.text), (speech) => ({
      audio: arrayBufferToBase64(speech.buffer),
      contentType: speech.contentType,
    })),
  )
  onMessage<HasSessionRequest>(BUI_HAS_SESSION_MESSAGE, async () => {
    const response: HasSessionResponse = { hasSession: await hasClerkSession() }
    return response
  })
  onMessage<FetchJobResultRequest>(BUI_FETCH_JOB_RESULT_MESSAGE, (message) =>
    backendJson('agentJobs', `/api/v1/jobs/${message.jobId}`),
  )
  onMessage<CapturePageRequest>(BUI_CAPTURE_PAGE_MESSAGE, (message, sender) =>
    capturePageToCorpus(message, sender.tab),
  )
}
