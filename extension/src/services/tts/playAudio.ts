import { AUDIO_FADE_DURATION_S } from '@/const/voice'
import { pushDebugLogs } from '@/lib/debugLog'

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

export function fadeOutPageAudio(): void {
  const context = getSharedAudioContext()
  const gain = getMasterGain()
  const now = context.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(gain.gain.value, now)
  gain.gain.linearRampToValueAtTime(0, now + AUDIO_FADE_DURATION_S)
}

function restoreAudioVolume(): void {
  const context = getSharedAudioContext()
  const gain = getMasterGain()
  const now = context.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(gain.gain.value, now)
  gain.gain.linearRampToValueAtTime(1, now + AUDIO_FADE_DURATION_S)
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
  window.addEventListener('pageshow', () => {
    restoreAudioVolume()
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
