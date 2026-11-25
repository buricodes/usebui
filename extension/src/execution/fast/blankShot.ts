const TOLERANCE = 6

export const PROBE_SIZE = 32

export function isBlankShot(pixels: Uint8ClampedArray): boolean {
  for (let i = 4; i < pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      if (Math.abs((pixels[i + channel] ?? 0) - (pixels[channel] ?? 0)) > TOLERANCE) return false
    }
  }
  return true
}
