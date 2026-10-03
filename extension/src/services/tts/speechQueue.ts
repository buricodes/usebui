import { SPEECH_QUEUE_DEFAULT_PRIORITY } from '@/const/voice'

import { playClip } from './audioOutput'
import type { PlayingClip } from './audioOutput'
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
  stop: (() => void) | null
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
    void playNext()
  }

  async function playNext() {
    if (current || queue.length === 0) return
    const item = queue.shift()!
    const token: CurrentPlayback = { id: item.id, stop: null, cancelled: false }
    current = token

    let buffer: ArrayBuffer | null
    try {
      buffer = await resolveAudio(item)
    } catch (error) {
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

    let clip: PlayingClip | null
    try {
      clip = await playClip(item.id, buffer, () => token.cancelled)
    } catch (error) {
      if (token.cancelled) return
      item.onError?.(error)
      finishAndAdvance()
      return
    }
    if (token.cancelled) {
      clip?.stop()
      return
    }
    if (!clip) {
      finishAndAdvance()
      return
    }

    token.stop = clip.stop
    item.onStart?.()
    void clip.ended.then(() => {
      if (token.cancelled) return
      item.onEnd?.()
      finishAndAdvance()
    })
  }

  function enqueue(item: SpeechItem) {
    sortedInsert(item)
    void playNext()
  }

  function interrupt() {
    queue = []
    if (current) {
      current.cancelled = true
      current.stop?.()
      current = null
    }
  }

  return { enqueue, interrupt }
}
