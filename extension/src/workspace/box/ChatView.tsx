import { useEffect, useRef, useState } from 'react'

import type { ChatLine } from '@/session/chatLines'

import { Text } from '../kit'
import { MicIcon } from './boxIcons'
import { BuiLogo } from './BuiLogo'
import { dayLabel, timeLabel } from './boxText'

type ChatViewProps = { lines: ChatLine[]; talkKeys: string }

function Said({ line }: { line: ChatLine }) {
  if (line.role === 'user') {
    return (
      <div className="flex flex-col items-end gap-1 pl-28">
        <div className="rounded-2xl border border-solid border-white/14 px-3.5 py-2">
          <Text variant="body" tone="body" className="whitespace-pre-line select-text">
            {line.text}
          </Text>
        </div>
        <Text variant="meta" tone="faint" className="px-1">
          {timeLabel(line.at)}
        </Text>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-3 pr-28">
      <span className="pt-px">
        <BuiLogo size={20} />
      </span>
      <div className="flex flex-col gap-1">
        <Text variant="body" tone="strong" className="whitespace-pre-line select-text">
          {line.text}
        </Text>
        <Text variant="meta" tone="faint">
          {timeLabel(line.at)}
        </Text>
      </div>
    </div>
  )
}

function Lines({ lines }: { lines: ChatLine[] }) {
  const end = useRef<HTMLDivElement>(null)
  const [now] = useState(() => Date.now())
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [lines.length])
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pt-5 pb-2">
      {lines.map((line, index) => {
        const day = dayLabel(line.at, now)
        const newDay = index === 0 || dayLabel(lines[index - 1]?.at ?? 0, now) !== day
        return (
          <div key={line.id} className="flex flex-col gap-4">
            {newDay && (
              <Text variant="meta" tone="faint" className="self-center">
                {day}
              </Text>
            )}
            <Said line={line} />
          </div>
        )
      })}
      <div ref={end} />
    </div>
  )
}

export function ChatView({ lines, talkKeys }: ChatViewProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-10 text-center">
          <Text variant="subtitle" tone="strong">
            Nothing said today
          </Text>
          <Text variant="small" tone="muted">
            Hold {talkKeys} while you talk. Today's chat shows up here and clears tomorrow.
          </Text>
        </div>
      ) : (
        <Lines lines={lines} />
      )}
      <div className="flex flex-none items-center justify-center gap-2 py-2.5 text-white/55">
        <MicIcon size={14} />
        <Text variant="small" tone="muted">
          Hold {talkKeys} while you talk, let go when you're done
        </Text>
      </div>
    </div>
  )
}
