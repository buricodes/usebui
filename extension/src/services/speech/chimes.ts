export type ChimeKind = 'wake' | 'gesture'

type Chime = {
  wave: OscillatorType
  fromHz: number
  toHz?: number
  peak: number
  attackS: number
  durationS: number
}

const CHIMES: Record<ChimeKind, Chime> = {
  wake: { wave: 'sine', fromHz: 420, toHz: 660, peak: 0.1, attackS: 0.06, durationS: 0.32 },
  gesture: { wave: 'triangle', fromHz: 880, peak: 0.12, attackS: 0.02, durationS: 0.14 },
}

export function synthChime(context: AudioContext, kind: ChimeKind): void {
  const chime = CHIMES[kind]
  const now = context.currentTime
  const end = now + chime.durationS
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.type = chime.wave
  oscillator.connect(gain)
  gain.connect(context.destination)

  oscillator.frequency.setValueAtTime(chime.fromHz, now)
  if (chime.toHz) oscillator.frequency.exponentialRampToValueAtTime(chime.toHz, end)
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(chime.peak, now + chime.attackS)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  oscillator.start(now)
  oscillator.stop(end)
}
