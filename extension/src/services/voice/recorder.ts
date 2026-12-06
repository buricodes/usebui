import { MAX_RECORDING_MS } from '@/const/voice'

import type { VoiceErrorReason, VoiceRecordingEvent } from './VoiceService'

const PREFERRED_MIME_TYPE = 'audio/webm'

export type Recorder = {
  stop: () => void
}

function stripCodecParams(mimeType: string): string {
  return mimeType.split(';')[0]?.trim() || PREFERRED_MIME_TYPE
}

function pickMimeType(): string | undefined {
  return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(PREFERRED_MIME_TYPE)
    ? PREFERRED_MIME_TYPE
    : undefined
}

export function toErrorReason(error: unknown): VoiceErrorReason {
  const name = error instanceof DOMException ? error.name : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'permission-denied'
    case 'NotFoundError':
      return 'unavailable'
    default:
      return 'unknown'
  }
}

export async function openMicrophone(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({ audio: true })
}

export function startRecorder(
  stream: MediaStream,
  onFinished: (recording: VoiceRecordingEvent | null) => void,
): Recorder {
  const mimeType = pickMimeType()
  const mediaRecorder = mimeType
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream)
  const chunks: BlobPart[] = []
  const maxRecordingTimer = setTimeout(() => stop(), MAX_RECORDING_MS)

  function release() {
    clearTimeout(maxRecordingTimer)
    stream.getTracks().forEach((track) => track.stop())
  }

  mediaRecorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data)
  }
  mediaRecorder.onstop = () => {
    release()
    const contentType = stripCodecParams(mediaRecorder.mimeType || PREFERRED_MIME_TYPE)
    const blob = new Blob(chunks, { type: contentType })
    onFinished(blob.size > 0 ? { blob, contentType } : null)
  }
  mediaRecorder.start()

  function stop() {
    if (mediaRecorder.state === 'recording') mediaRecorder.stop()
  }

  return { stop }
}
