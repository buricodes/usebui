import { playWakeChime } from '@/services/fillerAudio'

import type {
  VoiceErrorReason,
  VoiceRecordingEvent,
  VoiceService,
  VoiceState,
} from './VoiceService'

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
  const recordingListeners = new Set<(event: VoiceRecordingEvent) => void>()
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

  function handleRecordingStopped() {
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
    recordingListeners.forEach((listener) => listener({ blob, contentType }))
  }

  function finishTurn(error?: { reason: VoiceErrorReason }) {
    if (error) emitError(error.reason)
    setState('idle')
  }

  async function startListening() {
    playWakeChime()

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
      playWakeChime()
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

  function onRecording(listener: (event: VoiceRecordingEvent) => void) {
    recordingListeners.add(listener)
    return () => recordingListeners.delete(listener)
  }

  function onStateChange(listener: (state: VoiceState) => void) {
    stateListeners.add(listener)
    return () => stateListeners.delete(listener)
  }

  function onError(listener: (reason: VoiceErrorReason) => void) {
    errorListeners.add(listener)
    return () => errorListeners.delete(listener)
  }

  return { startListening, stopListening, onRecording, onStateChange, onError, finishTurn }
}
