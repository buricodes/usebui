import type { MetricFigure } from '@/types/api/models.generated'

import { Text } from './Text'

type FiguresProps = { figures: MetricFigure[]; onAccent?: boolean; className?: string }

export function Figures({ figures, onAccent, className }: FiguresProps) {
  return (
    <div className={`flex flex-wrap gap-x-5 gap-y-2 ${className ?? ''}`}>
      {figures.map((figure) => (
        <div key={figure.label} className="flex flex-col gap-1">
          <Text
            variant="tiny"
            tone={onAccent ? 'inherit' : 'faint'}
            className={onAccent ? 'opacity-60' : ''}
          >
            {figure.label}
          </Text>
          <Text variant="figure" tone={onAccent ? 'inherit' : 'strong'}>
            {figure.value}
          </Text>
        </div>
      ))}
    </div>
  )
}
