import { useState } from 'react'

import type { SummaryPoint } from '@/types/workspace'

import { Chip } from './Chip'
import { TypewriterText } from './TypewriterText'

type SummaryCardProps = {
  paragraphs: string[]
  points: SummaryPoint[]
  note?: string
  suggestedActions?: string[]
}

export function SummaryCard({ paragraphs, points, note, suggestedActions }: SummaryCardProps) {
  const [paragraphsTyped, setParagraphsTyped] = useState(0)
  const [pointsRevealed, setPointsRevealed] = useState(false)
  const [noteTyped, setNoteTyped] = useState(false)

  const allParagraphsTyped = paragraphsTyped >= paragraphs.length
  const pointsSettled = points.length === 0 || pointsRevealed
  const noteSettled = !note || noteTyped

  const showPoints = allParagraphsTyped && points.length > 0
  const showNote = allParagraphsTyped && pointsSettled && !!note
  const showActions = allParagraphsTyped && pointsSettled && noteSettled && !!suggestedActions?.length

  return (
    <div className="flex flex-col gap-3">
      {paragraphs.map((paragraph, index) =>
        index <= paragraphsTyped ? (
          <TypewriterText
            key={index}
            text={paragraph}
            className="m-0 text-pretty font-normal text-[13px] leading-[1.5] text-white/88"
            onDone={() => setParagraphsTyped((typed) => Math.max(typed, index + 1))}
          />
        ) : null,
      )}

      {showPoints && (
        <div
          className="bui-fade-in-up flex flex-col gap-3 rounded-xl border border-white/9 bg-white/5 p-3"
          onAnimationEnd={() => setPointsRevealed(true)}
        >
          {points.map((point) => (
            <div key={point.label} className="flex items-start gap-3">
              <span
                className="min-w-16 flex-none font-medium text-[12.5px] leading-[1.4]"
                style={{ color: point.labelColor }}
              >
                {point.label}
              </span>
              <span className="flex-1 font-normal text-[12.5px] leading-[1.4] text-white/78">
                {point.description}
              </span>
            </div>
          ))}
        </div>
      )}

      {showNote && (
        <TypewriterText
          text={note ?? ''}
          className="m-0 text-pretty font-normal text-[13px] leading-[1.5] text-white/88"
          onDone={() => setNoteTyped(true)}
        />
      )}

      {showActions && (
        <div className="bui-fade-in-up flex flex-wrap gap-[7px] pt-0.5">
          {suggestedActions?.map((action) => (
            <Chip key={action} background="rgba(255,255,255,.07)" textColor="rgba(255,255,255,.8)" outline>
              {action}
            </Chip>
          ))}
        </div>
      )}
    </div>
  )
}
