export type Zoom = { scale: number; x: number; y: number }

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 }

const MIN_SCALE = 1
const MAX_SCALE = 4
const TAP_SCALE = 2.5

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

function clampPan(zoom: Zoom, width: number, height: number): Zoom {
  if (zoom.scale <= MIN_SCALE) return NO_ZOOM
  const maxX = ((zoom.scale - 1) * width) / 2
  const maxY = ((zoom.scale - 1) * height) / 2
  return {
    scale: zoom.scale,
    x: Math.min(maxX, Math.max(-maxX, zoom.x)),
    y: Math.min(maxY, Math.max(-maxY, zoom.y)),
  }
}

export function zoomBy(zoom: Zoom, factor: number, width: number, height: number): Zoom {
  const scale = clampScale(zoom.scale * factor)
  const ratio = scale / zoom.scale
  return clampPan({ scale, x: zoom.x * ratio, y: zoom.y * ratio }, width, height)
}

export function toggleZoom(zoom: Zoom): Zoom {
  return zoom.scale > MIN_SCALE ? NO_ZOOM : { scale: TAP_SCALE, x: 0, y: 0 }
}

export function panBy(zoom: Zoom, dx: number, dy: number, width: number, height: number): Zoom {
  return clampPan({ ...zoom, x: zoom.x + dx, y: zoom.y + dy }, width, height)
}

export function stepIndex(index: number, step: number, count: number): number {
  return (index + step + count) % count
}
