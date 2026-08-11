import { base64ToArrayBuffer } from '@/utils/audioEncoding'
import { pushDebugLogs } from '@/lib/debugLog'

import {
  decodeAudioBuffer,
  getMasterGain,
  getSharedAudioContext,
  safeStopSource,
} from './playAudio'

const SENTENCE_STALL_TIMEOUT_MS = 1500

export type AudioChunk = {
  sentenceIndex: number
  seq: number
  mime: string
  b64: string
}

export type TurnAudioQueue = {
  enqueue: (chunk: AudioChunk) => void
  cancel: () => void
}

type SentencePosition = { sentenceIndex: number; seq: number }

export function createTurnAudioQueue(
  onSentenceError?: (sentenceIndex: number, error: unknown) => void,
  onFirstAudioStart?: () => void,
): TurnAudioQueue {
  const pending = new Map<number, Map<number, AudioChunk>>()
  const scheduledSources = new Set<AudioBufferSourceNode>()

  let nextExpected: SentencePosition = { sentenceIndex: 0, seq: 0 }
  let nextStartTime: number | null = null
  let schedulingChain: Promise<void> = Promise.resolve()
  let stallTimer: ReturnType<typeof setTimeout> | null = null
  let firstStartFired = false
  let cancelled = false

  function isStale(chunk: AudioChunk): boolean {
    if (chunk.sentenceIndex < nextExpected.sentenceIndex) return true
    if (chunk.sentenceIndex > nextExpected.sentenceIndex) return false
    return chunk.seq < nextExpected.seq
  }

  function clearStallTimer() {
    if (stallTimer === null) return
    clearTimeout(stallTimer)
    stallTimer = null
  }

  function lowestPendingSentenceAfter(sentenceIndex: number): number | null {
    let lowest: number | null = null
    for (const candidate of pending.keys()) {
      if (candidate <= sentenceIndex) continue
      if (lowest === null || candidate < lowest) lowest = candidate
    }
    return lowest
  }

  function armStallTimer() {
    if (stallTimer !== null || cancelled) return
    stallTimer = setTimeout(() => {
      stallTimer = null
      const laterSentenceIndex = lowestPendingSentenceAfter(nextExpected.sentenceIndex)
      if (laterSentenceIndex === null) {
        armStallTimer()
        return
      }

      pushDebugLogs([
        `[audioQueue] sentence ${nextExpected.sentenceIndex} stalled, skipping to ${laterSentenceIndex}`,
      ])
      onSentenceError?.(
        nextExpected.sentenceIndex,
        new Error(
          `no chunk for sentence ${nextExpected.sentenceIndex} seq ${nextExpected.seq} within ${SENTENCE_STALL_TIMEOUT_MS}ms`,
        ),
      )
      pending.delete(nextExpected.sentenceIndex)
      nextExpected = { sentenceIndex: laterSentenceIndex, seq: 0 }
      drain()
    }, SENTENCE_STALL_TIMEOUT_MS)
  }

  function drain() {
    while (true) {
      const bySeq = pending.get(nextExpected.sentenceIndex)
      const chunk = bySeq?.get(nextExpected.seq)
      if (chunk) {
        bySeq!.delete(nextExpected.seq)
        if (bySeq!.size === 0) pending.delete(nextExpected.sentenceIndex)

        release(chunk)
        nextExpected = { sentenceIndex: nextExpected.sentenceIndex, seq: nextExpected.seq + 1 }
        continue
      }

      const laterSentenceIndex = lowestPendingSentenceAfter(nextExpected.sentenceIndex)
      if (laterSentenceIndex !== null) {
        clearStallTimer()
        nextExpected = { sentenceIndex: laterSentenceIndex, seq: 0 }
        continue
      }

      break
    }
    armStallTimer()
  }

  function release(chunk: AudioChunk) {
    schedulingChain = schedulingChain.then(() => scheduleChunk(chunk))
  }

  async function scheduleChunk(chunk: AudioChunk) {
    if (cancelled) return
    const context = getSharedAudioContext()

    let decoded: AudioBuffer | null
    try {
      decoded = await decodeAudioBuffer(context, base64ToArrayBuffer(chunk.b64), () => cancelled)
    } catch (error) {
      pushDebugLogs([
        `[audioQueue] sentence ${chunk.sentenceIndex} seq ${chunk.seq} decode failed: ` +
          `${error instanceof Error ? error.message : String(error)}`,
      ])
      onSentenceError?.(chunk.sentenceIndex, error)
      return
    }
    if (!decoded) return

    const startAt = Math.max(nextStartTime ?? context.currentTime, context.currentTime)

    const source = context.createBufferSource()
    source.buffer = decoded
    source.connect(getMasterGain())
    scheduledSources.add(source)
    source.onended = () => scheduledSources.delete(source)
    source.start(startAt)
    pushDebugLogs([
      `[audioQueue] sentence ${chunk.sentenceIndex} seq ${chunk.seq} scheduled at ${startAt.toFixed(2)}s`,
    ])

    if (!firstStartFired) {
      firstStartFired = true
      onFirstAudioStart?.()
    }

    nextStartTime = startAt + decoded.duration
  }

  function enqueue(chunk: AudioChunk) {
    if (cancelled || isStale(chunk)) return

    clearStallTimer()
    const bySeq = pending.get(chunk.sentenceIndex) ?? new Map<number, AudioChunk>()
    bySeq.set(chunk.seq, chunk)
    pending.set(chunk.sentenceIndex, bySeq)

    drain()
  }

  function cancel() {
    cancelled = true
    clearStallTimer()
    pending.clear()
    for (const source of scheduledSources) safeStopSource(source)
    scheduledSources.clear()
    nextStartTime = null
  }

  return { enqueue, cancel }
}
