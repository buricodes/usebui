import { useEffect, useRef } from 'react'

import type { TrailPoint } from '@/hooks/useCursorTrail'

const STROKE_WIDTH = 2

// INFO: quadratic-through-midpoints smoothing — turns raw sampled points into one continuous
// curve instead of visibly straight/segmented joints between them.
function smoothPath(points: TrailPoint[]): string {
  const first = points[0]
  if (!first) return ''
  if (points.length === 1) return `M ${first.x} ${first.y}`

  let d = `M ${first.x} ${first.y} `
  for (let i = 1; i < points.length - 1; i++) {
    const current = points[i]
    const next = points[i + 1]
    if (!current || !next) continue
    const midX = (current.x + next.x) / 2
    const midY = (current.y + next.y) / 2
    d += `Q ${current.x} ${current.y} ${midX} ${midY} `
  }
  const last = points[points.length - 1]
  if (last) d += `L ${last.x} ${last.y}`
  return d
}

type CursorTrailProps = {
  points: TrailPoint[]
  color: string
}

export function CursorTrail({ points, color }: CursorTrailProps) {
  const pathRef = useRef<SVGPathElement>(null)
  const d = smoothPath(points)

  // INFO: same technique as smartBui-web's useDrawOnHover — dasharray/dashoffset sized to the
  // path's actual rendered length, rather than any opacity/blur trick, for the "drawn line" look.
  useEffect(() => {
    const path = pathRef.current
    if (!path || !d) return
    const length = path.getTotalLength()
    path.style.strokeDasharray = `${length}`
    path.style.strokeDashoffset = '0'
  }, [d])

  if (points.length < 2) return null

  return (
    <svg className="bui-trail-svg">
      <path
        ref={pathRef}
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={STROKE_WIDTH}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
