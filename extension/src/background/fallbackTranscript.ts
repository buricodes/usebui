import type { EncodedRecording } from '@/services/voice/protocol'
import type { TranscribeRequest, TranscribeResponse } from '@/types/api/models.generated'

import { backendJson } from './backendFetch'

export async function withTranscript(
  recording: EncodedRecording | null,
): Promise<EncodedRecording | null> {
  if (!recording || recording.transcript?.trim() || !recording.audio) return recording
  const started = performance.now()
  const json: TranscribeRequest = { audio: recording.audio, contentType: recording.contentType }
  const reply = await backendJson<TranscribeResponse>('/api/v1/stt', { json })
  const transcript = reply.ok ? reply.data?.transcript?.trim() : undefined
  if (!transcript) return recording
  return { ...recording, transcript, sttMs: Math.round(performance.now() - started) }
}
