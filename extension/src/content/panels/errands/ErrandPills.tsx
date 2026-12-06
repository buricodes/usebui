import { AnimatePresence, motion } from 'motion/react'

import type { TaskCard } from '@/execution/fast/taskCards'
import { BUI_SANS_FONT } from '@/lib/buiFonts'

import { needsAnswer } from './glanceText'
import { NeedsYouCard } from './NeedsYouCard'

const ENTER = { type: 'spring', visualDuration: 0.36, bounce: 0.2 } as const

export function ErrandPills({ cards }: { cards: TaskCard[] }) {
  return (
    <div
      className="pointer-events-none fixed top-3 right-3 z-[2147483646] flex flex-col items-end gap-2"
      style={{ fontFamily: BUI_SANS_FONT }}
    >
      <AnimatePresence>
        {cards.filter(needsAnswer).map((card) => (
          <motion.div
            key={card.taskId}
            layout
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0, transition: ENTER }}
            exit={{ opacity: 0, x: 24 }}
          >
            <NeedsYouCard card={card} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
