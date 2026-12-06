const HEIGHT = 30
const BAR_WIDTH = 5
const GAP = 3
const STRONG_FROM = 60

export function Sparkline({ values }: { values: number[] }) {
  const max = Math.max(...values, 0)
  return (
    <div className="flex items-end" style={{ gap: GAP, height: HEIGHT }} aria-hidden>
      {values.map((value, index) => {
        const percent = max > 0 ? (value / max) * 100 : 0
        return (
          <span
            key={index}
            className="min-h-[3px] rounded-[2px]"
            style={{
              width: BAR_WIDTH,
              height: `${percent}%`,
              background: `rgba(26,26,26,${percent > STRONG_FROM ? '.85' : '.35'})`,
            }}
          />
        )
      })}
    </div>
  )
}
