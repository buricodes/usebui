const DASH_STROKE_WIDTH = 3
const DASH_PATTERN = '12 8'
const DASH_RADIUS = 2

type MarqueeBoxProps = {
  left: number
  top: number
  width: number
  height: number
}

export function MarqueeBox({ left, top, width, height }: MarqueeBoxProps) {
  return (
    <div
      className="bui-marquee-box"
      style={{ left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }}
    >
      <svg width={width} height={height} className="bui-marquee-dash">
        <rect
          x={DASH_STROKE_WIDTH / 2}
          y={DASH_STROKE_WIDTH / 2}
          width={Math.max(width - DASH_STROKE_WIDTH, 0)}
          height={Math.max(height - DASH_STROKE_WIDTH, 0)}
          rx={DASH_RADIUS}
          ry={DASH_RADIUS}
          fill="none"
          stroke="var(--bui-primary)"
          strokeWidth={DASH_STROKE_WIDTH}
          strokeDasharray={DASH_PATTERN}
        />
      </svg>
    </div>
  )
}
