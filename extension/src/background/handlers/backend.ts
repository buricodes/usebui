import { mapResult } from '@/lib/backendError'
import { BUI_HAS_SESSION_MESSAGE, BUI_PROFILE_MESSAGE } from '@/services/auth/protocol'
import type { HasSessionResponse } from '@/services/auth/protocol'
import { BUI_DELETE_MEMORY_MESSAGE, BUI_LIST_MEMORIES_MESSAGE } from '@/services/memories/protocol'
import type { MemoryList } from '@/types/api/models.generated'
import { fetchSpokenNotice, synthesizeSpeech } from '@/background/backend/speechClient'
import {
  arrayBufferToBase64,
  BUI_SIGNED_OUT_NOTICE_MESSAGE,
  BUI_SPEAK_MESSAGE,
} from '@/services/speech'
import { listen } from '@/messaging'

import { backendJson } from '../backendFetch'
import { getSignedInProfile, hasClerkSession } from '../clerkAuth'

export function registerBackendHandlers() {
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
  listen(BUI_LIST_MEMORIES_MESSAGE, () => backendJson<MemoryList>('/api/v1/memories'))
  listen(BUI_DELETE_MEMORY_MESSAGE, (message) =>
    backendJson(`/api/v1/memories/${message.id}`, { method: 'DELETE' }),
  )
}
