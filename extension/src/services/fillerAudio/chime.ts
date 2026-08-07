import { getSharedAudioContext } from '@/services/tts'

const CHIME_DURATION_S = 0.18

// INFO: synthesized, not a decoded asset — fires with no fetch/decode round trip, right on mic-close.
export function playChime(): void {
  const context = getSharedAudioContext()
  if (context.state === 'suspended') return

  const now = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(880, now)
  oscillator.frequency.setValueAtTime(1320, now + 0.08)
  gain.gain.setValueAtTime(0.15, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + CHIME_DURATION_S)

  oscillator.start(now)
  oscillator.stop(now + CHIME_DURATION_S)
}
