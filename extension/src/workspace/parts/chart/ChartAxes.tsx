import { bandCentre, labelStride, shortLabel, yFor } from './chartGeometry'
import { SVG_TEXT } from '../../kit'
import type { Plot } from './chartGeometry'
import { formatTick } from './chartScale'

const AXIS_LINE = 'rgba(255,255,255,.32)'

type AxesProps = {
  plot: Plot
  labels: string[]
  xTitle?: string
  yTitle?: string
}

function ValueScale({ plot }: { plot: Plot }) {
  return (
    <g>
      {plot.scale.ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={0}
            x2={plot.width}
            y1={yFor(tick, plot)}
            y2={yFor(tick, plot)}
            stroke="rgba(255,255,255,.08)"
          />
          <text x={-8} y={yFor(tick, plot) + 4} textAnchor="end" className={SVG_TEXT.axis}>
            {formatTick(tick, plot.scale)}
          </text>
        </g>
      ))}
    </g>
  )
}

function AxisTitles({ plot, xTitle, yTitle }: Omit<AxesProps, 'labels'>) {
  return (
    <g className={SVG_TEXT.axisTitle}>
      {xTitle && (
        <text x={plot.width / 2} y={plot.height + 42} textAnchor="middle">
          {xTitle}
        </text>
      )}
      {yTitle && (
        <text
          transform={`translate(${-plot.padding.left + 12},${plot.height / 2}) rotate(-90)`}
          textAnchor="middle"
        >
          {yTitle}
        </text>
      )}
    </g>
  )
}

export function ChartAxes({ plot, labels, xTitle, yTitle }: AxesProps) {
  const stride = labelStride(plot, labels)
  return (
    <g>
      <ValueScale plot={plot} />
      <line x1={0} x2={0} y1={0} y2={plot.height} stroke={AXIS_LINE} />
      <line x1={0} x2={plot.width} y1={plot.height} y2={plot.height} stroke={AXIS_LINE} />
      {labels.map((label, index) =>
        index % stride === 0 ? (
          <text
            key={`${index}-${label}`}
            x={bandCentre(index, plot)}
            y={plot.height + 18}
            textAnchor="middle"
            className={SVG_TEXT.axis}
          >
            {shortLabel(label)}
          </text>
        ) : null,
      )}
      <AxisTitles plot={plot} xTitle={xTitle} yTitle={yTitle} />
    </g>
  )
}
