import { useState } from 'react'

import { hasWindow, isFinished } from '@/execution/fast/taskCards'
import type { CardActivity, TaskCard } from '@/execution/fast/taskCards'
import type { CardAction } from '@/services/act/protocol'

import { Button, Text } from '../kit'
import { BackIcon, ErrandIcon } from './boxIcons'
import { shortGoal } from './panelTitle'
import { ReportView } from './ReportView'
import { trailItems } from './errandTrail'
import type { TrailState } from './errandTrail'

export type ErrandsProps = {
  cards: TaskCard[]
  focus?: string
  onAction: (taskId: string, action: CardAction) => void
  onSave?: (card: TaskCard) => void
}

const DOT: Record<CardActivity, string> = {
  thinking: 'bg-[#ff9061] shadow-[0_0_0_3px_rgba(255,144,97,0.2)]',
  acting: 'bg-[#ff9061] shadow-[0_0_0_3px_rgba(255,144,97,0.2)]',
  waiting: 'bg-[#fcd34d]',
  done: 'bg-[#6ee7b7]',
  stopped: 'bg-white/30',
  failed: 'bg-[#fca5a5]',
}

const STATUS: Record<CardActivity, string> = {
  thinking: 'Starting',
  acting: 'Working',
  waiting: 'Needs you',
  done: 'Done',
  stopped: 'Stopped by you',
  failed: 'Hit a snag',
}

function minutes(card: TaskCard, now: number): string {
  const seconds = Math.max(0, Math.round(((card.endedAt ?? now) - card.startedAt) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function Row({ card, onPick }: { card: TaskCard; onPick: () => void }) {
  return (
    <Button
      variant="bare"
      onClick={onPick}
      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border-none bg-transparent p-2.5 text-left hover:bg-white/4`}
    >
      <span className={`mt-[5px] h-2 w-2 flex-none rounded-full ${DOT[card.activity]}`} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <Text variant="emphasis" tone="strong" className="line-clamp-2">
          {shortGoal(card.goal)}
        </Text>
        <Text variant="meta" tone="faint">
          {STATUS[card.activity]} · round {Math.max(1, card.rounds)}
        </Text>
      </span>
    </Button>
  )
}

const TRAIL_TONES = { done: 'body', now: 'strong', next: 'faint' } as const

function TrailMark({ state }: { state: TrailState }) {
  if (state === 'now') {
    return (
      <span className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full border-[1.5px] border-solid border-[#ff9061]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#ff9061]" />
      </span>
    )
  }
  if (state === 'next') {
    return (
      <span className="mt-0.5 h-5 w-5 flex-none rounded-full border-[1.5px] border-solid border-white/20" />
    )
  }
  return (
    <span className="mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full bg-[#6ee7b7]/16 text-[#6ee7b7]">
      <Text variant="tiny">✓</Text>
    </span>
  )
}

function Trail({ card }: { card: TaskCard }) {
  const items = trailItems(card)
  if (items.length === 0) return null
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {items.map((item, index) => (
        <li key={index} className="flex gap-3">
          <span className="flex flex-col items-center">
            <TrailMark state={item.state} />
            {index < items.length - 1 && <span className="min-h-3 w-px flex-1 bg-white/12" />}
          </span>
          <span className="flex flex-col pb-3">
            <Text variant="body" tone={TRAIL_TONES[item.state]}>
              {item.text}
            </Text>
            {item.state === 'now' && (
              <Text variant="meta" className="text-[#ffb38a]">
                Now
              </Text>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}

function DetailActions({
  card,
  onAction,
  onSave,
}: { card: TaskCard } & Omit<ErrandsProps, 'cards' | 'focus'>) {
  const [saved, setSaved] = useState(false)
  const finished = isFinished(card)
  return (
    <div className="mt-auto flex items-center gap-2 border-t border-solid border-white/10 py-3">
      {!finished && (
        <Button variant="outline" onClick={() => onAction(card.taskId, 'stop')}>
          Stop
        </Button>
      )}
      {hasWindow(card) && (
        <Button variant="outline" onClick={() => onAction(card.taskId, 'show')}>
          Show its window
        </Button>
      )}
      {finished && card.summary && onSave && (
        <Button
          variant="outline"
          disabled={saved}
          onClick={() => {
            onSave(card)
            setSaved(true)
          }}
        >
          {saved ? 'Saved to your library' : 'Save to library'}
        </Button>
      )}
      {card.background && finished && (
        <Button variant="ghost" onClick={() => onAction(card.taskId, 'dismiss')}>
          Dismiss
        </Button>
      )}
      <Text variant="meta" tone="faint" className="ml-auto">
        Bui tells you out loud when it's done
      </Text>
    </div>
  )
}

function placeOf(card: TaskCard): string {
  if (!card.background) return 'on your tab'
  return card.tabId >= 0 ? 'in its own tabs behind yours' : 'researching on the web'
}

type DetailProps = { card: TaskCard; onBack: () => void } & Omit<ErrandsProps, 'cards' | 'focus'>

function Detail({ card, onAction, onSave, onBack }: DetailProps) {
  const [now] = useState(() => Date.now())
  const finished = isFinished(card)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-4">
      <Button variant="ghost" onClick={onBack} className="flex w-fit items-center gap-1.5 px-0">
        <BackIcon />
        All errands
      </Button>
      <Text as="h3" variant="title" tone="strong" className="pt-2">
        {shortGoal(card.goal)}
      </Text>
      <Text variant="meta" tone="muted" className="pt-1">
        {STATUS[card.activity]} · {minutes(card, now)} · {placeOf(card)}
      </Text>
      <div className="mt-5 flex min-h-0 flex-col gap-4 overflow-y-auto">
        {finished && card.summary && <ReportView report={card.summary} images={card.images} />}
        {finished && trailItems(card).length > 0 && (
          <Text variant="label" tone="faint" className="pt-2">
            How it got there
          </Text>
        )}
        <Trail card={card} />
        {card.noted && (
          <Text variant="small" tone="soft" className="rounded-xl bg-white/4 px-3 py-2.5">
            Noted so far: {card.noted}
          </Text>
        )}
      </div>
      <DetailActions card={card} onAction={onAction} onSave={onSave} />
    </div>
  )
}

function Section({
  label,
  cards,
  onPick,
}: {
  label: string
  cards: TaskCard[]
  onPick: (id: string) => void
}) {
  if (cards.length === 0) return null
  return (
    <>
      <Text variant="label" tone="faint" className="px-2.5 pt-3 pb-1.5">
        {label}
      </Text>
      {cards.map((card) => (
        <Row key={card.taskId} card={card} onPick={() => onPick(card.taskId)} />
      ))}
    </>
  )
}

function ErrandList({ cards, onPick }: { cards: TaskCard[]; onPick: (id: string) => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3.5 py-3">
      <Section label="Running" cards={cards.filter((card) => !isFinished(card))} onPick={onPick} />
      <Section label="Done today" cards={cards.filter(isFinished)} onPick={onPick} />
      <Text variant="meta" tone="faint" className="mt-auto px-2.5 pt-4">
        Free runs 1 errand at a time, Plus 3 and Pro 5
      </Text>
    </div>
  )
}

export function ErrandsView({ cards, focus, onAction, onSave }: ErrandsProps) {
  const [picked, setPicked] = useState<string | null | undefined>(focus)
  const [seenFocus, setSeenFocus] = useState(focus)
  if (focus !== seenFocus) {
    setSeenFocus(focus)
    setPicked(focus)
  }
  if (cards.length === 0) return <ErrandsEmpty />
  const chosen =
    picked === undefined && cards.length === 1
      ? cards[0]
      : cards.find((card) => card.taskId === picked)
  if (!chosen) return <ErrandList cards={cards} onPick={setPicked} />
  return (
    <Detail
      key={chosen.taskId}
      card={chosen}
      onAction={onAction}
      onSave={onSave}
      onBack={() => setPicked(null)}
    />
  )
}

function ErrandsEmpty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-10 text-center text-white/45">
      <ErrandIcon size={26} />
      <Text variant="subtitle" tone="strong">
        No errands running
      </Text>
      <Text variant="small" tone="muted">
        Bui sends bigger jobs off on its own while you carry on.
      </Text>
      <Text variant="small" tone="soft">
        Try "dig into both of these"
      </Text>
    </div>
  )
}
