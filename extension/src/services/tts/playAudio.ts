import { pushDebugLogs } from '@/lib/debugLog'

const NAVIGATION_FADE_DURATION_S = 0.15

let audioContext: AudioContext | null = null
let masterGain: GainNode | null = null

export function getSharedAudioContext(): AudioContext {
  audioContext ??= new AudioContext()
  return audioContext
}

export function getMasterGain(): GainNode {
  if (!masterGain) {
    masterGain = getSharedAudioContext().createGain()
    masterGain.connect(getSharedAudioContext().destination)
  }
  return masterGain
}

export function fadeOutAudio(): void {
  const context = getSharedAudioContext()
  const gain = getMasterGain()
  const now = context.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(gain.gain.value, now)
  gain.gain.linearRampToValueAtTime(0, now + NAVIGATION_FADE_DURATION_S)
}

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

export function watchAudioContextLifecycle(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    const context = getSharedAudioContext()
    if (context.state === 'suspended') context.resume().catch(() => {})
  })
}

export async function decodeAudioBuffer(
  context: AudioContext,
  buffer: ArrayBuffer,
  isCancelled: () => boolean,
): Promise<AudioBuffer | null> {
  if (context.state === 'suspended') await context.resume()
  if (isCancelled()) return null
  const decoded = await context.decodeAudioData(buffer)
  return isCancelled() ? null : decoded
}

export function safeStopSource(source: AudioBufferSourceNode | null): void {
  try {
    source?.stop()
  } catch (error) {
    void error
  }
}

export type AudioPlayback = {
  cancel: () => void
}

export type PlayAudioBufferOptions = {
  onStart?: () => void
  onEnd?: () => void
  onError?: (error: unknown) => void
}

export function playAudioBuffer(
  buffer: ArrayBuffer,
  { onStart, onEnd, onError }: PlayAudioBufferOptions = {},
): AudioPlayback {
  let cancelled = false
  let source: AudioBufferSourceNode | null = null

  ;(async () => {
    try {
      const context = getSharedAudioContext()
      pushDebugLogs([`[speech] playAudioBuffer: context state before resume: ${context.state}`])

      const decoded = await decodeAudioBuffer(context, buffer, () => cancelled)
      if (!decoded) {
        pushDebugLogs(['[speech] playAudioBuffer: cancelled before playback started'])
        return
      }
      pushDebugLogs([
        `[speech] playAudioBuffer: decoded ${decoded.duration.toFixed(2)}s of audio, context state: ${context.state}`,
      ])

      source = context.createBufferSource()
      source.buffer = decoded
      source.connect(getMasterGain())
      // onended fires both on natural completion and on cancel()'s source.stop() — only the
      // former should count as "finished speaking", so guard on cancelled here.
      source.onended = () => {
        if (!cancelled) onEnd?.()
      }
      onStart?.()
      source.start()
      pushDebugLogs(['[speech] playAudioBuffer: source.start() called'])
    } catch (error) {
      onStart?.()
      pushDebugLogs([
        `[speech] playback failed: ${error instanceof Error ? error.message : String(error)}`,
      ])
      if (!cancelled) {
        onError?.(error)
        onEnd?.()
      }
    }
  })()

  return {
    cancel: () => {
      cancelled = true
      safeStopSource(source)
    },
  }
}
