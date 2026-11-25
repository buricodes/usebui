import { Text } from '../kit'
import { ShimmerLines } from './ShimmerLines'

const LEAD_LINES = ['w-[94%]', 'w-[86%]', 'w-[58%]']
const BODY_LINES = ['w-[90%]', 'w-[96%]', 'w-[72%]']
const TRAIL_LINES = ['w-[88%]', 'w-[64%]']
const BAR_HEIGHTS = ['h-[100px]', 'h-[74px]', 'h-[58px]', 'h-[46px]']

export function PanelSkeleton({ goal, activity }: { goal: string; activity?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-6" aria-busy="true">
      <span className="sr-only">{activity ?? `Putting together: ${goal}`}</span>
      <ShimmerLines widths={LEAD_LINES} height="h-4" />
      <div className="flex h-[120px] items-end gap-3 border-b border-solid border-white/12">
        {BAR_HEIGHTS.map((height) => (
          <div key={height} className={`bui-shimmer flex-1 rounded-t-md ${height}`} />
        ))}
      </div>
      <ShimmerLines widths={BODY_LINES} />
    </div>
  )
}

export function TrailingSkeleton({ activity }: { activity?: string }) {
  return (
    <div className="flex flex-col gap-3 pt-1" aria-busy="true">
      {activity && (
        <Text variant="smallEmphasis" tone="muted">
          {activity}
        </Text>
      )}
      <ShimmerLines widths={TRAIL_LINES} />
    </div>
  )
}
