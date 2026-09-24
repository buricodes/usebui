import { DOCK_HOST_ID } from '@/const/dom'

const INK_ON_DARK = '#ff8a5c'
const INK_ON_LIGHT = '#e2582b'
const HALO_ON_DARK = 'rgba(18, 12, 8, 0.6)'
const HALO_ON_LIGHT = 'rgba(255, 255, 255, 0.85)'
const OPAQUE_ALPHA = 0.5
const DARK_LUMINANCE = 0.4

export type Ink = { colour: string; halo: string }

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

export function inkFor(rect: DOMRect): Ink {
  const x = Math.min(Math.max(rect.left + rect.width / 2, 0), window.innerWidth - 1)
  const y = Math.min(Math.max(rect.top + rect.height / 2, 0), window.innerHeight - 1)
  const [r, g, b] = backgroundAt(x, y)
  return relativeLuminance(r, g, b) < DARK_LUMINANCE
    ? { colour: INK_ON_DARK, halo: HALO_ON_DARK }
    : { colour: INK_ON_LIGHT, halo: HALO_ON_LIGHT }
}
