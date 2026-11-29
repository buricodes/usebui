export type Rgba = [number, number, number, number]

function linearChannel(c: number): number {
  const v = c / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * linearChannel(r) + 0.7152 * linearChannel(g) + 0.0722 * linearChannel(b)
}

export function parseRgba(value: string): Rgba | null {
  const match = value.match(/rgba?\(([^)]+)\)/)
  if (!match) return null
  const parts = match[1]!
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number)
  if (parts.length < 3 || parts.some(Number.isNaN)) return null
  return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1]
}

function hexChannels(hex: string): number[] {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16))
}

export function mixHex(from: string, to: string, amount: number): string {
  const share = Math.min(1, Math.max(0, amount))
  const end = hexChannels(to)
  const mixed = hexChannels(from).map((value, i) => Math.round(value + (end[i]! - value) * share))
  return `rgb(${mixed.join(',')})`
}
