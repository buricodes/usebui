import { Text } from '../kit'
import { ShimmerLines } from './ShimmerLines'

const LEAD_LINES = ['w-[94%]', 'w-[86%]', 'w-[58%]']
const BODY_LINES = ['w-[90%]', 'w-[96%]', 'w-[72%]']
const TRAIL_LINES = ['w-[88%]', 'w-[64%]']

export function PanelSkeleton({ goal, activity }: { goal: string; activity?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[820px] flex-col gap-6" aria-busy="true">
      <Text variant="smallEmphasis" tone="muted">
        {activity ?? `Putting together: ${goal}`}
      </Text>
      <ShimmerLines widths={LEAD_LINES} height="h-4" />
      <div className="grid grid-cols-3 gap-3">
        {LEAD_LINES.map((key) => (
          <div key={key} className="bui-shimmer h-[104px] rounded-[18px]" />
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
