import { getMasterGain, getSharedAudioContext } from '@/services/speech/pagePlayback'

type Blip = { from: number; to: number; length: number; volume: number; at: number }
type Hiss = {
  filter: BiquadFilterType
  from: number
  to: number
  length: number
  volume: number
  at: number
}
type Sound = { blips: Blip[]; hisses: Hiss[] }

const OPEN_SOUND: Sound = {
  blips: [
    { from: 230, to: 90, length: 0.18, volume: 0.3, at: 0 },
    { from: 320, to: 120, length: 0.16, volume: 0.22, at: 0.08 },
    { from: 190, to: 70, length: 0.2, volume: 0.25, at: 0.17 },
  ],
  hisses: [{ filter: 'highpass', from: 3500, to: 3500, length: 0.7, volume: 0.035, at: 0 }],
}

const CLOSE_SOUND: Sound = {
  blips: [
    { from: 90, to: 260, length: 0.18, volume: 0.18, at: 0.12 },
    { from: 120, to: 340, length: 0.16, volume: 0.18, at: 0.26 },
    { from: 200, to: 620, length: 0.12, volume: 0.25, at: 0.46 },
  ],
  hisses: [{ filter: 'bandpass', from: 1800, to: 350, length: 0.5, volume: 0.12, at: 0 }],
}

let noise: AudioBuffer | null = null

function noiseBuffer(context: AudioContext): AudioBuffer {
  if (noise) return noise
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  noise = buffer
  return buffer
}

function envelope(context: AudioContext, start: number, volume: number, length: number): GainNode {
  const gain = context.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  gain.connect(getMasterGain())
  return gain
}

function playBlip(context: AudioContext, blip: Blip) {
  const start = context.currentTime + blip.at
  const oscillator = context.createOscillator()
  oscillator.frequency.setValueAtTime(blip.from, start)
  oscillator.frequency.exponentialRampToValueAtTime(blip.to, start + blip.length)
  oscillator.connect(envelope(context, start, blip.volume, blip.length))
  oscillator.start(start)
  oscillator.stop(start + blip.length + 0.05)
}

function playHiss(context: AudioContext, hiss: Hiss) {
  const start = context.currentTime + hiss.at
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  source.buffer = noiseBuffer(context)
  source.loop = true
  filter.type = hiss.filter
  filter.frequency.setValueAtTime(hiss.from, start)
  filter.frequency.exponentialRampToValueAtTime(hiss.to, start + hiss.length)
  source.connect(filter).connect(envelope(context, start, hiss.volume, hiss.length))
  source.start(start)
  source.stop(start + hiss.length + 0.05)
}

function play(sound: Sound) {
  try {
    const context = getSharedAudioContext()
    if (context.state === 'suspended') void context.resume()
    sound.blips.forEach((blip) => playBlip(context, blip))
    sound.hisses.forEach((hiss) => playHiss(context, hiss))
  } catch {
    return
  }
}

export const playLavaOpen = () => play(OPEN_SOUND)
export const playLavaClose = () => play(CLOSE_SOUND)
