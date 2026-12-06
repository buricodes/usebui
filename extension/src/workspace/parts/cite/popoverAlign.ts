export type PopoverAlign = 'start' | 'end'

type Edges = { left: number; right: number }

export function popoverAlign(anchor: Edges, bounds: Edges, width: number): PopoverAlign {
  const fitsRight = anchor.left + width <= bounds.right
  const fitsLeft = anchor.right - width >= bounds.left
  return fitsRight || !fitsLeft ? 'start' : 'end'
}
