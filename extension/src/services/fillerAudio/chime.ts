import { getSharedAudioContext } from '@/services/tts'

const WAKE_CHIME_DURATION_S = 0.32
export async function playWakeChime(): Promise<void> {
  const context = getSharedAudioContext()
  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch {
      return
    }
  }
  if (context.state !== 'running') return

  const now = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(420, now)
  oscillator.frequency.exponentialRampToValueAtTime(660, now + WAKE_CHIME_DURATION_S)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.1, now + 0.06)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + WAKE_CHIME_DURATION_S)

  oscillator.start(now)
  oscillator.stop(now + WAKE_CHIME_DURATION_S)
}

const AGENT_SPAWN_CHIME_DURATION_S = 0.22

export async function playAgentSpawnChime(): Promise<void> {
  const context = getSharedAudioContext()
  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch {
      return
    }
  }
  if (context.state !== 'running') return

  const now = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(520, now)
  oscillator.frequency.exponentialRampToValueAtTime(880, now + AGENT_SPAWN_CHIME_DURATION_S)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + AGENT_SPAWN_CHIME_DURATION_S)

  oscillator.start(now)
  oscillator.stop(now + AGENT_SPAWN_CHIME_DURATION_S)
}

const AGENT_DESPAWN_CHIME_DURATION_S = 0.22

export async function playAgentDespawnChime(): Promise<void> {
  const context = getSharedAudioContext()
  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch {
      return
    }
  }
  if (context.state !== 'running') return

  const now = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'sine'
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(880, now)
  oscillator.frequency.exponentialRampToValueAtTime(520, now + AGENT_DESPAWN_CHIME_DURATION_S)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.09, now + 0.04)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + AGENT_DESPAWN_CHIME_DURATION_S)

  oscillator.start(now)
  oscillator.stop(now + AGENT_DESPAWN_CHIME_DURATION_S)
}

const GESTURE_CHIME_DURATION_S = 0.14

export async function playGestureChime(): Promise<void> {
  const context = getSharedAudioContext()
  if (context.state === 'suspended') {
    try {
      await context.resume()
    } catch {
      return
    }
  }
  if (context.state !== 'running') return

  const now = context.currentTime
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = 'triangle'
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(880, now)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + GESTURE_CHIME_DURATION_S)

  oscillator.start(now)
  oscillator.stop(now + GESTURE_CHIME_DURATION_S)
}
