import { AnimatePresence, motion } from 'motion/react'

import { isFinished } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import { BUI_SANS_FONT } from '@/lib/buiFonts'
import { shortGoal } from '@/workspace/box/panelTitle'
import { Button, Text } from '@/workspace/kit'

import { ErrandPill, Ring } from './ErrandParts'
import { useNow } from './useNow'

const LIST_FROM = 3
const FINISHED_STAYS_MS = 30_000
const TICK_MS = 5_000
const ENTER = { type: 'spring', visualDuration: 0.36, bounce: 0.2 } as const

type ErrandPillsProps = { cards: TaskCard[]; onOpen: () => void }

function ErrandList({ cards, onOpen }: ErrandPillsProps) {
  return (
    <div className="pointer-events-auto flex w-[320px] flex-col overflow-hidden rounded-[22px] border border-solid border-white/10 bg-black text-white shadow-[0_14px_36px_rgba(0,0,0,0.3)]">
      {cards.map((card) => (
        <Button
          key={card.taskId}
          variant="bare"
          onClick={onOpen}
          className="flex w-full cursor-pointer items-center gap-3 border-x-0 border-t-0 border-b border-solid border-white/6 bg-transparent px-3.5 py-2.5 text-left last:border-b-0"
        >
          <Ring card={card} />
          <span className="flex min-w-0 flex-1 flex-col">
            <Text variant="emphasis" tone="strong" className="truncate">
              {shortGoal(card.goal)}
            </Text>
            <Text variant="meta" tone="faint" className="truncate">
              {card.step || 'Getting started'}
            </Text>
          </span>
        </Button>
      ))}
    </div>
  )
}

export function ErrandPills({ cards: all, onOpen }: ErrandPillsProps) {
  const now = useNow(TICK_MS)
  const cards = all.filter(
    (card) => !isFinished(card) || now - (card.endedAt ?? now) < FINISHED_STAYS_MS,
  )
  const asking = cards.filter((card) => card.activity === 'waiting')
  const listed = cards.length >= LIST_FROM
  const pills = listed ? asking : cards
  return (
    <div
      className="pointer-events-none fixed top-3 right-3 z-[2147483646] flex flex-col items-end gap-2"
      style={{ fontFamily: BUI_SANS_FONT }}
    >
      <AnimatePresence>
        {pills.map((card) => (
          <motion.div
            key={card.taskId}
            layout
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0, transition: ENTER }}
            exit={{ opacity: 0, x: 24 }}
          >
            <ErrandPill card={card} onOpen={onOpen} />
          </motion.div>
        ))}
        {listed && (
          <motion.div key="errand-list" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <ErrandList
              cards={cards.filter((card) => card.activity !== 'waiting')}
              onOpen={onOpen}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
