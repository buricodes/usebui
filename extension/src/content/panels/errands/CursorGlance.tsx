import { AnimatePresence, motion, useTransform } from 'motion/react'
import type { MotionValue } from 'motion/react'

import { glanceCards } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import { BUI_SANS_FONT } from '@/lib/buiFonts'
import { shortGoal } from '@/workspace/box/panelTitle'
import { Dot, Text } from '@/workspace/kit'

import { glanceState } from './glanceText'
import { useNow } from './useNow'

const TICK_MS = 1000
const BESIDE_CURSOR = { x: 34, y: 3 }
const RUNNING = '#ff9061'
const WAITING = '#fcd34d'

type CursorPoint = { x: MotionValue<number>; y: MotionValue<number> }

function GlanceRow({ card }: { card: TaskCard }) {
  const now = useNow(TICK_MS)
  const waiting = card.activity === 'waiting'
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <Dot colour={waiting ? WAITING : RUNNING} size={6} />
      <Text variant="meta" tone="strong" className="font-medium">
        {shortGoal(card.goal)}
      </Text>
      <Text
        variant="meta"
        tone={waiting ? 'inherit' : 'muted'}
        className={waiting ? 'text-[#fcd34d]' : ''}
      >
        {glanceState(card, now)}
      </Text>
    </span>
  )
}

const CHIP_MOTION = {
  initial: { opacity: 0, scale: 0.9, x: -6 },
  animate: { opacity: 1, scale: 1, x: 0 },
  exit: { opacity: 0, scale: 0.9, x: -6 },
  transition: { duration: 0.18 },
}

export function CursorGlance({ cards, x, y }: CursorPoint & { cards: TaskCard[] }) {
  const running = glanceCards(cards)
  const left = useTransform(x, (value) => value + BESIDE_CURSOR.x)
  const top = useTransform(y, (value) => value + BESIDE_CURSOR.y)
  return (
    <motion.div
      className="pointer-events-none fixed top-0 left-0 z-[2147483646] flex flex-col items-start gap-1"
      style={{ x: left, y: top, fontFamily: BUI_SANS_FONT }}
    >
      <AnimatePresence initial={false}>
        {running.map((card) => (
          <motion.div
            key={card.taskId}
            layout
            {...CHIP_MOTION}
            className="origin-left rounded-[12px] border border-solid border-white/15 bg-black px-2.5 py-1.5 text-white shadow-[0_8px_20px_rgba(0,0,0,0.25)]"
          >
            <GlanceRow card={card} />
          </motion.div>
        ))}
      </AnimatePresence>
    </motion.div>
  )
}
