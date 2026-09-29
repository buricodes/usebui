import { SPEECH_QUEUE_DEFAULT_PRIORITY } from '@/const/voice'
import { describeBackendError, describeException, isBackendError } from '@/lib/backendError'
import { pushDebugLogs } from '@/lib/debugLog'

import {
  decodeAudioBuffer,
  getMasterGain,
  getSharedAudioContext,
  safeStopSource,
} from './playAudio'
import { requestSpeechAudio } from './requestSpeech'

export type SpeechItem = {
  id: string
  text: string
  audio?: ArrayBuffer
  priority?: number
  onStart?: () => void
  onEnd?: () => void
  onError?: (error: unknown) => void
}

export type SpeechQueue = {
  enqueue: (item: SpeechItem) => void
  interrupt: () => void
}

type CurrentPlayback = {
  id: string
  source: AudioBufferSourceNode | null
  cancelled: boolean
}

export function createSpeechQueue(): SpeechQueue {
  let queue: SpeechItem[] = []
  let current: CurrentPlayback | null = null

  function sortedInsert(item: SpeechItem) {
    const priority = item.priority ?? SPEECH_QUEUE_DEFAULT_PRIORITY
    const index = queue.findIndex(
      (queued) => (queued.priority ?? SPEECH_QUEUE_DEFAULT_PRIORITY) > priority,
    )
    if (index === -1) queue.push(item)
    else queue.splice(index, 0, item)
  }

  async function resolveAudio(item: SpeechItem): Promise<ArrayBuffer | null> {
    if (item.audio) return item.audio
    const trimmed = item.text.trim()
    if (!trimmed) return null
    const speech = await requestSpeechAudio(trimmed)
    if (!speech.ok) throw speech.error
    return speech.data.buffer
  }

  function finishAndAdvance() {
    current = null
    playNext()
  }

  async function playNext() {
    if (current || queue.length === 0) return
    const item = queue.shift()!
    const token: CurrentPlayback = { id: item.id, source: null, cancelled: false }
    current = token

    let buffer: ArrayBuffer | null
    try {
      buffer = await resolveAudio(item)
    } catch (error) {
      pushDebugLogs([
        `[speechQueue] "${item.id}" synthesis failed: ${isBackendError(error) ? describeBackendError(error) : describeException(error)}`,
      ])
      if (token.cancelled) return
      item.onError?.(error)
      finishAndAdvance()
      return
    }
    if (token.cancelled) return

    if (!buffer) {
      item.onStart?.()
      item.onEnd?.()
      finishAndAdvance()
      return
    }

    const context = getSharedAudioContext()
    let decoded: AudioBuffer | null
    try {
      decoded = await decodeAudioBuffer(context, buffer, () => token.cancelled)
    } catch (error) {
      pushDebugLogs([
        `[speechQueue] "${item.id}" decode failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      if (token.cancelled) return
      item.onError?.(error)
      finishAndAdvance()
      return
    }
    if (!decoded || token.cancelled) {
      if (!token.cancelled) finishAndAdvance()
      return
    }

    const source = context.createBufferSource()
    source.buffer = decoded
    source.connect(getMasterGain())
    token.source = source
    source.onended = () => {
      if (token.cancelled) return
      item.onEnd?.()
      finishAndAdvance()
    }
    item.onStart?.()
    source.start()
    pushDebugLogs([`[speechQueue] "${item.id}" started, ${decoded.duration.toFixed(2)}s`])
  }

  function enqueue(item: SpeechItem) {
    sortedInsert(item)
    playNext()
  }

  function interrupt() {
    queue = []
    if (current) {
      current.cancelled = true
      safeStopSource(current.source)
      current = null
    }
  }

  return { enqueue, interrupt }
}
