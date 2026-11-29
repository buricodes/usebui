import {
  MAX_RECORDING_MS,
  PAGE_ACTIVITY_GRACE_MS,
  SILENCE_DURATION_MS,
  SILENCE_POLL_INTERVAL_MS,
  SILENCE_RMS_THRESHOLD,
} from '@/const/voice'

import { createSpeechLevel } from './speechLevel'
import type { VoiceErrorReason, VoiceRecordingEvent } from './VoiceService'

const PREFERRED_MIME_TYPE = 'audio/webm'

export type Recorder = {
  stop: () => void
  noteActivity: () => void
}

function stripCodecParams(mimeType: string): string {
  return mimeType.split(';')[0]?.trim() || PREFERRED_MIME_TYPE
}

function pickMimeType(): string | undefined {
  return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(PREFERRED_MIME_TYPE)
    ? PREFERRED_MIME_TYPE
    : undefined
}

function computeRms(data: Uint8Array): number {
  let sumSquares = 0
  for (const value of data) {
    const normalized = (value - 128) / 128
    sumSquares += normalized * normalized
  }
  return Math.sqrt(sumSquares / data.length)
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
  const audioContext = new AudioContext()
  const analyser = audioContext.createAnalyser()
  analyser.fftSize = 2048
  audioContext.createMediaStreamSource(stream).connect(analyser)
  const data = new Uint8Array(analyser.frequencyBinCount)

  const isSpeech = createSpeechLevel(SILENCE_RMS_THRESHOLD)
  let hasDetectedSpeech = false
  let silenceStartedAt: number | null = null
  let lastActivityAt = -Infinity

  const silenceTimer = setInterval(() => {
    analyser.getByteTimeDomainData(data)
    if (isSpeech(computeRms(data))) {
      hasDetectedSpeech = true
      silenceStartedAt = null
      return
    }
    if (!hasDetectedSpeech) return
    const now = Date.now()
    silenceStartedAt ??= now
    const quiet = now - silenceStartedAt >= SILENCE_DURATION_MS
    const idle = now - lastActivityAt >= PAGE_ACTIVITY_GRACE_MS
    if (quiet && idle) stop()
  }, SILENCE_POLL_INTERVAL_MS)
  const maxRecordingTimer = setTimeout(() => stop(), MAX_RECORDING_MS)

  function release() {
    clearInterval(silenceTimer)
    clearTimeout(maxRecordingTimer)
    void audioContext.close()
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

  function noteActivity() {
    lastActivityAt = Date.now()
  }

  return { stop, noteActivity }
}
