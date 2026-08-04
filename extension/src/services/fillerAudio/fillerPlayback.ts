import { getSharedAudioContext } from '@/services/tts'
import { pushDebugLogs } from '@/lib/debugLog'

import { FILLER_CLIPS } from './clips'
import type { FillerClip } from './clips'

// INFO: decode once per clip, reused forever — AudioBufferSourceNode is single-use, the AudioBuffer it wraps isn't.
const decodedClips = new Map<FillerClip, Promise<AudioBuffer>>()

function loadDecodedClip(clip: FillerClip): Promise<AudioBuffer> {
  const cached = decodedClips.get(clip)
  if (cached) return cached

  const promise = fetch(chrome.runtime.getURL(`audio/${FILLER_CLIPS[clip]}`))
    .then((response) => response.arrayBuffer())
    .then((bytes) => getSharedAudioContext().decodeAudioData(bytes))

  decodedClips.set(clip, promise)
  return promise
}

export type FillerPlayback = {
  cancel: () => void
}

// INFO: redundant given useFillerAudio's cancel-before-start; only matters if called directly, bypassing that hook.
let currentToken = 0

// INFO: returns a cancel() handle immediately — works whether the clip hasn't started yet or is already playing.
export function startFillerAudio(
  clip: FillerClip,
  onError?: (error: unknown) => void,
): FillerPlayback {
  const token = ++currentToken
  let cancelled = false
  let source: AudioBufferSourceNode | null = null

  ;(async () => {
    try {
      const context = getSharedAudioContext()
      pushDebugLogs([`[fillerAudio] "${clip}": context state before resume: ${context.state}`])
      if (context.state === 'suspended') await context.resume()

      const decoded = await loadDecodedClip(clip)
      pushDebugLogs([
        `[fillerAudio] "${clip}": decoded ${decoded.duration.toFixed(2)}s, context state: ${context.state}`,
      ])
      if (cancelled || token !== currentToken) {
        pushDebugLogs([`[fillerAudio] "${clip}": skipped (cancelled or superseded)`])
        return
      }

      source = context.createBufferSource()
      source.buffer = decoded
      source.connect(context.destination)
      source.start()
      pushDebugLogs([`[fillerAudio] "${clip}": source.start() called`])
    } catch (error) {
      pushDebugLogs([
        `[fillerAudio] failed to play "${clip}": ${error instanceof Error ? error.message : String(error)}`,
      ])
      if (!cancelled) onError?.(error)
    }
  })()

  return {
    cancel: () => {
      cancelled = true
      try {
        source?.stop()
      } catch {
        // already stopped or finished naturally
      }
    },
  }
}
