import { arrayBufferToBase64 } from '@/utils/audioEncoding'
import { pushDebugLogs } from '@/lib/debugLog'

import type {
  VoiceErrorReason,
  VoiceService,
  VoiceState,
  VoiceTranscriptEvent,
} from './VoiceService'
import { BUI_TRANSCRIBE_MESSAGE } from './protocol'
import type { TranscribeMessageRequest, TranscribeMessageResponse } from './protocol'

const STT_PROVIDER = 'elevenlabs'
const PREFERRED_MIME_TYPE = 'audio/webm'
const SILENCE_RMS_THRESHOLD = 0.02
const SILENCE_DURATION_MS = 1000
const SILENCE_POLL_INTERVAL_MS = 100
const MAX_RECORDING_MS = 30000

function stripCodecParams(mimeType: string): string {
  return mimeType.split(';')[0]?.trim() || PREFERRED_MIME_TYPE
}

function pickMimeType(): string | undefined {
  return typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(PREFERRED_MIME_TYPE)
    ? PREFERRED_MIME_TYPE
    : undefined
}

function toErrorReason(error: unknown): VoiceErrorReason {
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

function computeRms(data: Uint8Array): number {
  let sumSquares = 0
  for (const value of data) {
    const normalized = (value - 128) / 128
    sumSquares += normalized * normalized
  }
  return Math.sqrt(sumSquares / data.length)
}

export function createPushToTalkVoiceService(): VoiceService {
  const transcriptListeners = new Set<(event: VoiceTranscriptEvent) => void>()
  const stateListeners = new Set<(state: VoiceState) => void>()
  const errorListeners = new Set<(reason: VoiceErrorReason) => void>()

  let mediaRecorder: MediaRecorder | null = null
  let chunks: BlobPart[] = []
  let stream: MediaStream | null = null
  let audioContext: AudioContext | null = null
  let silenceTimer: ReturnType<typeof setInterval> | null = null
  let maxRecordingTimer: ReturnType<typeof setTimeout> | null = null

  function setState(next: VoiceState) {
    stateListeners.forEach((listener) => listener(next))
  }

  function emitError(reason: VoiceErrorReason) {
    errorListeners.forEach((listener) => listener(reason))
  }

  function stopSilenceWatcher() {
    if (silenceTimer !== null) {
      clearInterval(silenceTimer)
      silenceTimer = null
    }
    if (maxRecordingTimer !== null) {
      clearTimeout(maxRecordingTimer)
      maxRecordingTimer = null
    }
    audioContext?.close()
    audioContext = null
  }

  function releaseStream() {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
  }

  function startSilenceWatcher(activeStream: MediaStream) {
    audioContext = new AudioContext()
    const source = audioContext.createMediaStreamSource(activeStream)
    const analyser = audioContext.createAnalyser()
    analyser.fftSize = 2048
    source.connect(analyser)

    const data = new Uint8Array(analyser.frequencyBinCount)
    let hasDetectedSpeech = false
    let silenceStartedAt: number | null = null

    silenceTimer = setInterval(() => {
      analyser.getByteTimeDomainData(data)
      const rms = computeRms(data)

      if (rms > SILENCE_RMS_THRESHOLD) {
        hasDetectedSpeech = true
        silenceStartedAt = null
        return
      }

      if (!hasDetectedSpeech) return

      if (silenceStartedAt === null) {
        silenceStartedAt = Date.now()
        return
      }

      if (Date.now() - silenceStartedAt >= SILENCE_DURATION_MS) stopListening()
    }, SILENCE_POLL_INTERVAL_MS)

    maxRecordingTimer = setTimeout(() => stopListening(), MAX_RECORDING_MS)
  }

  async function handleRecordingStopped() {
    const contentType = stripCodecParams(mediaRecorder?.mimeType || PREFERRED_MIME_TYPE)
    const blob = new Blob(chunks, { type: contentType })
    chunks = []
    releaseStream()

    if (blob.size === 0) {
      emitError('no-speech')
      setState('idle')
      return
    }

    setState('transcribing')

    const request: TranscribeMessageRequest = {
      type: BUI_TRANSCRIBE_MESSAGE,
      audio: arrayBufferToBase64(await blob.arrayBuffer()),
      contentType,
      provider: STT_PROVIDER,
    }

    try {
      const response = (await chrome.runtime.sendMessage(request)) as TranscribeMessageResponse
      if (!response || !response.text.trim()) {
        emitError('no-speech')
      } else {
        transcriptListeners.forEach((listener) =>
          listener({ transcript: response.text.trim(), isFinal: true }),
        )
      }
    } catch (error) {
      pushDebugLogs([
        `[voice] transcribe request failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      emitError('network')
    } finally {
      setState('idle')
    }
  }

  async function startListening() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      emitError(toErrorReason(error))
      setState('error')
      return
    }

    const mimeType = pickMimeType()
    mediaRecorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    chunks = []

    mediaRecorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    mediaRecorder.onstop = () => {
      stopSilenceWatcher()
      handleRecordingStopped()
    }

    mediaRecorder.start()
    startSilenceWatcher(stream)
    setState('listening')
  }

  function stopListening() {
    stopSilenceWatcher()
    if (mediaRecorder?.state === 'recording') {
      mediaRecorder.stop()
      return
    }
    releaseStream()
    setState('idle')
  }

  function onTranscript(listener: (event: VoiceTranscriptEvent) => void) {
    transcriptListeners.add(listener)
    return () => transcriptListeners.delete(listener)
  }

  function onStateChange(listener: (state: VoiceState) => void) {
    stateListeners.add(listener)
    return () => stateListeners.delete(listener)
  }

  function onError(listener: (reason: VoiceErrorReason) => void) {
    errorListeners.add(listener)
    return () => errorListeners.delete(listener)
  }

  return { startListening, stopListening, onTranscript, onStateChange, onError }
}
