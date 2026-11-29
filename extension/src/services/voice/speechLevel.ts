const NOISE_MARGIN = 2.5
const FLOOR_RISE = 0.02

export function createSpeechLevel(minLevel: number) {
  let floor = minLevel / 2
  return function isSpeech(rms: number): boolean {
    floor = rms < floor ? rms : floor + (rms - floor) * FLOOR_RISE
    return rms > Math.max(minLevel, floor * NOISE_MARGIN)
  }
}
