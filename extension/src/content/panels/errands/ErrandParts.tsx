import { useState } from 'react'
import type { ReactNode } from 'react'

import { hasWindow, isFinished } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import { sendCardAction } from '@/services/act/actClient'
import { shortGoal } from '@/workspace/box/panelTitle'
import { Button, Text } from '@/workspace/kit'

import { useCaptionNote } from '../useCaptionNote'
import { peekNoteText } from './errandNotes'

const SHELL =
  'pointer-events-auto bg-black text-white shadow-[0_14px_36px_rgba(0,0,0,0.3)] border border-solid border-white/10'

export function Ring({ card }: { card: TaskCard }) {
  if (card.activity === 'done') {
    return (
      <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden className="flex-none">
        <circle cx="14" cy="14" r="11" fill="rgba(110,231,183,0.16)" />
        <path
          d="M9 14.5l3.2 3.2L19 11"
          fill="none"
          stroke="#6ee7b7"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    )
  }
  if (card.activity === 'waiting') {
    return (
      <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden className="flex-none">
        <circle cx="14" cy="14" r="11" fill="none" stroke="#fcd34d" strokeWidth="2.5" />
        <text x="14" y="18.5" textAnchor="middle" fill="#fcd34d" fontSize="13" fontWeight="700">
          ?
        </text>
      </svg>
    )
  }
  const quiet = isFinished(card)
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      aria-hidden
      className={`flex-none ${quiet ? '' : 'animate-spin [animation-duration:1.6s]'}`}
    >
      <circle
        cx="14"
        cy="14"
        r="11"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="2.5"
      />
      {!quiet && (
        <circle
          cx="14"
          cy="14"
          r="11"
          fill="none"
          stroke="#ff9061"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="69"
          strokeDashoffset="46"
        />
      )}
    </svg>
  )
}

type PillProps = { card: TaskCard; wide?: boolean; children?: ReactNode }

function Pill({ card, wide = false, children }: PillProps) {
  return (
    <span
      className={`${SHELL} group flex h-10 items-center gap-2.5 rounded-full pr-1.5 pl-1.5 ${wide ? 'max-w-[440px]' : 'max-w-[320px] pr-3'}`}
    >
      <Ring card={card} />
      <Text variant="emphasis" tone="strong" className="truncate">
        {shortGoal(card.goal)}
      </Text>
      {children}
    </span>
  )
}

function PillButtons({ card }: { card: TaskCard }) {
  return (
    <span className="flex flex-none gap-1">
      <Button variant="outline" onClick={() => sendCardAction(card.taskId, 'stop')}>
        Stop
      </Button>
      {hasWindow(card) && (
        <Button variant="outline" onClick={() => sendCardAction(card.taskId, 'show')}>
          Show window
        </Button>
      )}
    </span>
  )
}

function WorkingPill({ card }: { card: TaskCard }) {
  const [open, setOpen] = useState(false)
  useCaptionNote(open ? peekNoteText(card) : null)
  return (
    <div
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      className="flex flex-col items-end"
    >
      <Pill card={card} wide={open}>
        {open ? (
          <PillButtons card={card} />
        ) : (
          <Text variant="meta" tone="faint" className="truncate">
            {card.step}
          </Text>
        )}
      </Pill>
    </div>
  )
}

function Choices({ card }: { card: TaskCard }) {
  const choices = card.question?.choices ?? []
  if (choices.length === 0) {
    return (
      <Text variant="meta" tone="faint">
        Tell Bui your answer
      </Text>
    )
  }
  return (
    <span className="flex flex-wrap gap-2">
      {choices.map((choice) => (
        <Button
          key={choice}
          variant="outline"
          className="text-center"
          onClick={() => sendCardAction(card.taskId, 'answer', choice)}
        >
          {choice}
        </Button>
      ))}
    </span>
  )
}

function NeedsYou({ card }: { card: TaskCard }) {
  return (
    <div
      className={`${SHELL} flex w-[320px] flex-col gap-3 rounded-[24px] border-[#fcd34d]/30 p-4`}
    >
      <span className="flex items-center gap-2.5">
        <Ring card={card} />
        <Text variant="emphasis" tone="strong" className="flex-1 truncate">
          {shortGoal(card.goal)}
        </Text>
        <Text variant="meta" className="text-[#fcd34d]">
          needs you
        </Text>
      </span>
      <Text as="p" variant="body" tone="body">
        {card.question?.text ?? card.step}
      </Text>
      <Choices card={card} />
    </div>
  )
}

function Finished({ card, onOpen }: { card: TaskCard; onOpen: () => void }) {
  return (
    <span className="group relative flex">
      <Button
        variant="bare"
        onClick={onOpen}
        aria-label={`Open ${shortGoal(card.goal)}`}
        className="cursor-pointer border-none bg-transparent p-0 text-left"
      >
        <Pill card={card} />
      </Button>
      <Button
        variant="bare"
        aria-label="Dismiss"
        className="pointer-events-auto absolute -top-1.5 -left-1.5 hidden h-5 w-5 cursor-pointer place-items-center rounded-full border border-solid border-white/15 bg-black text-white/70 group-hover:grid hover:text-white"
        onClick={() => sendCardAction(card.taskId, 'dismiss')}
      >
        <Text variant="tiny">✕</Text>
      </Button>
    </span>
  )
}

export function ErrandPill({ card, onOpen }: { card: TaskCard; onOpen: () => void }) {
  if (card.activity === 'waiting') return <NeedsYou card={card} />
  if (isFinished(card)) return <Finished card={card} onOpen={onOpen} />
  return <WorkingPill card={card} />
}
