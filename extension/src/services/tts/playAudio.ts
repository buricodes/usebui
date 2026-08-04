import { pushDebugLogs } from '@/lib/debugLog'

let audioContext: AudioContext | null = null

// INFO: one AudioContext for the whole extension — TTS and filler audio both play through this instance.
export function getSharedAudioContext(): AudioContext {
  audioContext ??= new AudioContext()
  return audioContext
}

// INFO: call synchronously inside a real gesture (keydown/click/submit), before any await, or Chrome may leave this suspended.
export function unlockAudioContext(): void {
  const context = getSharedAudioContext()
  pushDebugLogs([`[audio] unlock called, context state: ${context.state}`])
  if (context.state !== 'suspended') return

  context
    .resume()
    .then(() =>
      pushDebugLogs([`[audio] unlock resume() resolved, context state: ${context.state}`]),
    )
    .catch((error) =>
      pushDebugLogs([
        `[audio] unlock resume() rejected: ${error instanceof Error ? error.message : String(error)}`,
      ]),
    )
}

// INFO: Chrome can suspend this while the tab's backgrounded — call once at app init to auto-resume on visibility.
export function watchAudioContextLifecycle(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    const context = getSharedAudioContext()
    if (context.state === 'suspended') context.resume().catch(() => {})
  })
}

export type AudioPlayback = {
  cancel: () => void
}

// INFO: mirrors startFillerAudio — cancel() works before playback starts or mid-playback.
export function playAudioBuffer(
  buffer: ArrayBuffer,
  onStart?: () => void,
  onError?: (error: unknown) => void,
): AudioPlayback {
  let cancelled = false
  let source: AudioBufferSourceNode | null = null

  ;(async () => {
    try {
      const context = getSharedAudioContext()
      pushDebugLogs([`[speech] playAudioBuffer: context state before resume: ${context.state}`])
      if (context.state === 'suspended') await context.resume()
      if (cancelled) {
        pushDebugLogs(['[speech] playAudioBuffer: cancelled before decode'])
        return
      }

      const decoded = await context.decodeAudioData(buffer)
      pushDebugLogs([
        `[speech] playAudioBuffer: decoded ${decoded.duration.toFixed(2)}s of audio, context state: ${context.state}`,
      ])
      if (cancelled) {
        pushDebugLogs(['[speech] playAudioBuffer: cancelled after decode, before start'])
        return
      }

      source = context.createBufferSource()
      source.buffer = decoded
      source.connect(context.destination)
      onStart?.()
      source.start()
      pushDebugLogs(['[speech] playAudioBuffer: source.start() called'])
    } catch (error) {
      onStart?.()
      pushDebugLogs([
        `[speech] playback failed: ${error instanceof Error ? error.message : String(error)}`,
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
