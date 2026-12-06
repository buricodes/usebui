import { makeBackendError } from '@/lib/backendError'
import { showErrorNotice } from '@/lib/errorNotice'
import type { SpeechItem } from '@/services/speech/speechQueue'
import { requestSignedOutNotice } from '@/services/speech/requestSpeech'

const SIGNED_OUT_REPEAT_MS = 4000

type SignedOutDeps = {
  lastSpokenAt: { current: number }
  markSignedOut: () => void
  enqueueClip: (item: SpeechItem) => void
}

export function announceSignedOut({ lastSpokenAt, markSignedOut, enqueueClip }: SignedOutDeps) {
  markSignedOut()
  const notice = makeBackendError('unauthorized')
  showErrorNotice(notice)
  if (Date.now() - lastSpokenAt.current < SIGNED_OUT_REPEAT_MS) return
  lastSpokenAt.current = Date.now()
  void requestSignedOutNotice().then((result) => {
    if (!result.ok) return
    enqueueClip({ id: crypto.randomUUID(), text: notice.message, audio: result.data.buffer })
  })
}
