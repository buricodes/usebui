import { DOCK_HOST_ID } from '@/const/dom'
import type { CaptureMetadata } from '@/types/annotation'

const INK_ON_DARK = '#ff8a5c'
const INK_ON_LIGHT = '#e2582b'
const ACCENT_ON_DARK = '#ff6f9e'
const ACCENT_ON_LIGHT = '#cc2f63'
const BUSY_DEVIATION = 0.12
const TONES_ON_DARK = ['#ff6f9e', '#5cc8ff', '#ffd166', '#7ee081', '#c49bff']
const TONES_ON_LIGHT = ['#cc2f63', '#1c7ed6', '#d9480f', '#2b8a3e', '#7048e8']
const PAPER_ON_DARK = '#121214'
const PAPER_ON_LIGHT = '#ffffff'
const HALO_ON_DARK = 'rgba(18, 12, 8, 0.6)'
const HALO_ON_LIGHT = 'rgba(255, 255, 255, 0.85)'
const OPAQUE_ALPHA = 0.5
const DARK_LUMINANCE = 0.4

export type Ink = {
  colour: string
  halo: string
  accent: string
  tones: string[]
  paper: string
  busy: boolean
}

function parseRgba(value: string): [number, number, number, number] | null {
  const match = value.match(/rgba?\(([^)]+)\)/)
  if (!match) return null
  const parts = match[1]!
    .split(/[\s,/]+/)
    .filter(Boolean)
    .map(Number)
  if (parts.length < 3 || parts.some(Number.isNaN)) return null
  return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1]
}

function relativeLuminance(r: number, g: number, b: number): number {
  const channel = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function opaqueBackground(element: Element): [number, number, number] | null {
  const rgba = parseRgba(getComputedStyle(element).backgroundColor)
  return rgba && rgba[3] >= OPAQUE_ALPHA ? [rgba[0], rgba[1], rgba[2]] : null
}

function backgroundAt(x: number, y: number): [number, number, number] {
  for (const element of document.elementsFromPoint(x, y)) {
    if (element.id === DOCK_HOST_ID) continue
    const colour = opaqueBackground(element)
    if (colour) return colour
  }
  return (
    opaqueBackground(document.body) ?? opaqueBackground(document.documentElement) ?? [255, 255, 255]
  )
}

type Sampled = { mean: number; deviation: number }

function capturedLuminance(rect: DOMRect, capture: CaptureMetadata): Sampled | null {
  const grid = capture.luminance
  if (!grid || capture.viewportWidth <= 0 || capture.viewportHeight <= 0) return null
  const dx = window.scrollX - capture.scrollX
  const dy = window.scrollY - capture.scrollY
  const toCol = (x: number) =>
    Math.min(grid.cols - 1, Math.max(0, Math.floor(((x + dx) / capture.viewportWidth) * grid.cols)))
  const toRow = (y: number) =>
    Math.min(
      grid.rows - 1,
      Math.max(0, Math.floor(((y + dy) / capture.viewportHeight) * grid.rows)),
    )
  const values: number[] = []
  for (let row = toRow(rect.top); row <= toRow(rect.bottom); row++) {
    for (let col = toCol(rect.left); col <= toCol(rect.right); col++) {
      values.push((grid.values[row * grid.cols + col] ?? 0) / 1000)
    }
  }
  if (values.length === 0) return null
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length
  return { mean, deviation: Math.sqrt(variance) }
}

export function inkFor(rect: DOMRect, capture?: CaptureMetadata): Ink {
  const sampled = capture ? capturedLuminance(rect, capture) : null
  let luminance = sampled?.mean
  if (luminance === undefined) {
    const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth - 1)
    const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1)
    const [r, g, b] = backgroundAt(x, y)
    luminance = relativeLuminance(r, g, b)
  }
  const busy = (sampled?.deviation ?? 0) > BUSY_DEVIATION
  return luminance < DARK_LUMINANCE
    ? {
        colour: INK_ON_DARK,
        halo: HALO_ON_DARK,
        accent: ACCENT_ON_DARK,
        tones: TONES_ON_DARK,
        paper: PAPER_ON_DARK,
        busy,
      }
    : {
        colour: INK_ON_LIGHT,
        halo: HALO_ON_LIGHT,
        accent: ACCENT_ON_LIGHT,
        tones: TONES_ON_LIGHT,
        paper: PAPER_ON_LIGHT,
        busy,
      }
}
