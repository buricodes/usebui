import { useState } from 'react'

import { isFinished } from '@/execution/fast/taskCards'
import type { CardActivity, TaskCard } from '@/execution/fast/taskCards'
import type { CardAction } from '@/services/act/protocol'

import { Button, Text } from '../kit'
import { ErrandIcon } from './boxIcons'
import { shortGoal } from './panelTitle'
import { ReportView } from './ReportView'

export type ErrandsProps = {
  cards: TaskCard[]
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

function Row({ card, chosen, onPick }: { card: TaskCard; chosen: boolean; onPick: () => void }) {
  return (
    <Button
      variant="bare"
      onClick={onPick}
      className={`flex w-full cursor-pointer items-start gap-2.5 rounded-xl border-none p-2.5 text-left ${chosen ? 'bg-white/7' : 'bg-transparent hover:bg-white/4'}`}
    >
      <span className={`mt-[5px] h-2 w-2 flex-none rounded-full ${DOT[card.activity]}`} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <Text variant="emphasis" tone={chosen ? 'strong' : 'body'} className="line-clamp-2">
          {shortGoal(card.goal)}
        </Text>
        <Text variant="meta" tone="faint">
          {STATUS[card.activity]} · round {Math.max(1, card.rounds)}
        </Text>
      </span>
    </Button>
  )
}

function Trail({ card }: { card: TaskCard }) {
  const steps = card.trail ?? (card.step ? [card.step] : [])
  if (steps.length === 0) return null
  const running = !isFinished(card)
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {steps.map((step, index) => {
        const now = running && index === steps.length - 1
        return (
          <li key={index} className="flex gap-3">
            <span className="flex flex-col items-center">
              <span
                className={`mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full ${now ? 'border-[1.5px] border-solid border-[#ff9061]' : 'bg-[#6ee7b7]/16 text-[#6ee7b7]'}`}
              >
                {now ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff9061]" />
                ) : (
                  <Text variant="tiny">✓</Text>
                )}
              </span>
              {index < steps.length - 1 && <span className="min-h-3 w-px flex-1 bg-white/12" />}
            </span>
            <span className="flex flex-col pb-3">
              <Text variant="body" tone={now ? 'strong' : 'body'}>
                {step}
              </Text>
              {now && (
                <Text variant="meta" className="text-[#ffb38a]">
                  Now
                </Text>
              )}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function DetailActions({
  card,
  onAction,
  onSave,
}: { card: TaskCard } & Omit<ErrandsProps, 'cards'>) {
  const [saved, setSaved] = useState(false)
  const finished = isFinished(card)
  return (
    <div className="mt-auto flex items-center gap-2 border-t border-solid border-white/10 py-3">
      {!finished && (
        <Button variant="outline" onClick={() => onAction(card.taskId, 'stop')}>
          Stop
        </Button>
      )}
      {card.background && (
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

function Detail({ card, onAction, onSave }: { card: TaskCard } & Omit<ErrandsProps, 'cards'>) {
  const [now] = useState(() => Date.now())
  const finished = isFinished(card)
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col px-6 pt-5">
      <Text as="h3" variant="title" tone="strong">
        {shortGoal(card.goal)}
      </Text>
      <Text variant="meta" tone="muted" className="pt-1">
        {STATUS[card.activity]} · {minutes(card, now)} ·{' '}
        {card.background ? 'in its own window behind yours' : 'on your tab'}
      </Text>
      <div className="mt-5 flex min-h-0 flex-col gap-4 overflow-y-auto">
        {finished && card.summary && <ReportView report={card.summary} images={card.images} />}
        {finished && (card.trail?.length ?? 0) > 0 && (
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
  chosen,
  onPick,
}: {
  label: string
  cards: TaskCard[]
  chosen?: string
  onPick: (id: string) => void
}) {
  if (cards.length === 0) return null
  return (
    <>
      <Text variant="label" tone="faint" className="px-2.5 pt-3 pb-1.5">
        {label}
      </Text>
      {cards.map((card) => (
        <Row
          key={card.taskId}
          card={card}
          chosen={card.taskId === chosen}
          onPick={() => onPick(card.taskId)}
        />
      ))}
    </>
  )
}

export function ErrandsView({ cards, onAction, onSave }: ErrandsProps) {
  const [chosenId, setChosenId] = useState<string | null>(null)
  if (cards.length === 0) return <ErrandsEmpty />
  const chosen = cards.find((card) => card.taskId === chosenId) ?? cards[0]
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex w-[270px] flex-none flex-col overflow-y-auto border-r border-solid border-white/8 px-3.5 py-3">
        <Section
          label="Running"
          cards={cards.filter((card) => !isFinished(card))}
          chosen={chosen?.taskId}
          onPick={setChosenId}
        />
        <Section
          label="Done today"
          cards={cards.filter(isFinished)}
          chosen={chosen?.taskId}
          onPick={setChosenId}
        />
        <Text variant="meta" tone="faint" className="mt-auto px-2.5 pt-4">
          Up to three errands run at once
        </Text>
      </div>
      {chosen && <Detail key={chosen.taskId} card={chosen} onAction={onAction} onSave={onSave} />}
    </div>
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
