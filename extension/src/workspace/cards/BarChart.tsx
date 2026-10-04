type BarChartProps = {
  values: number[]
  getColor: (value: number) => string
  height: string
  barWidth?: string
  gap?: string
  valueLabels?: string[]
}

export function BarChart({
  values,
  getColor,
  height,
  barWidth,
  gap = '4px',
  valueLabels,
}: BarChartProps) {
  const max = Math.max(...values, 0)

  return (
    <div className="flex items-end" style={{ gap, height }}>
      {values.map((value, index) => {
        const percent = max > 0 ? (value / max) * 100 : 0
        const isPeak = value === max
        return (
          <div
            key={index}
            className="flex flex-col items-center justify-end"
            style={{ height, width: barWidth, flex: barWidth ? undefined : 1 }}
          >
            {valueLabels && (
              <span
                className="mb-1 text-[10.5px] leading-none font-medium whitespace-nowrap"
                style={{ color: isPeak ? '#F5D33F' : 'rgba(255,255,255,.42)' }}
              >
                {valueLabels[index]}
              </span>
            )}
            <span
              className="min-h-[3px] w-full rounded-[2px]"
              style={{ height: `${percent}%`, background: getColor(percent) }}
            />
          </div>
        )
      })}
    </div>
  )
}
