import type { PanelPartKind } from '@/types/api/models.generated'

import { ShimmerLines } from './ShimmerLines'

function Block({ height }: { height: string }) {
  return <div className={`bui-shimmer w-full rounded-2xl ${height}`} />
}

function ItemRows() {
  return (
    <div className="flex flex-col gap-5">
      {[0, 1].map((row) => (
        <div key={row} className="flex gap-4">
          <div className="bui-shimmer h-[76px] w-[112px] flex-none rounded-lg" />
          <div className="flex-1 pt-1">
            <ShimmerLines widths={['w-1/3', 'w-[85%]', 'w-[60%]']} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Pills() {
  return (
    <div className="flex gap-2">
      {['w-36', 'w-44', 'w-32'].map((width) => (
        <div key={width} className={`bui-shimmer h-8 rounded-full ${width}`} />
      ))}
    </div>
  )
}

const TEXT_LINES = ['w-[94%]', 'w-[88%]', 'w-[52%]']

const PLACEHOLDERS: Record<PanelPartKind, () => React.ReactElement> = {
  heading: () => <ShimmerLines widths={['w-1/3']} height="h-4" />,
  paragraph: () => <ShimmerLines widths={TEXT_LINES} />,
  list: () => <ShimmerLines widths={TEXT_LINES} />,
  points: () => <ShimmerLines widths={TEXT_LINES} />,
  callout: () => <Block height="h-16" />,
  steps: () => <ShimmerLines widths={['w-1/2', 'w-[45%]', 'w-[55%]']} />,
  items: ItemRows,
  gallery: () => <Block height="h-[320px]" />,
  table: () => <ShimmerLines widths={['w-full', 'w-full', 'w-full', 'w-full']} height="h-5" />,
  chart: () => <Block height="h-[260px]" />,
  metric: () => <div className="bui-shimmer h-[120px] w-full max-w-[280px] rounded-[20px]" />,
  choices: Pills,
  suggestions: Pills,
}

export function PartPlaceholder({ kind }: { kind: PanelPartKind }) {
  const Shape = PLACEHOLDERS[kind]
  return (
    <div aria-busy="true" className="w-full">
      <Shape />
    </div>
  )
}
