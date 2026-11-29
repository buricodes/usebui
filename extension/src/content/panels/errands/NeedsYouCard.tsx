import type { TaskCard } from '@/execution/fast/taskCards'
import { sendCardAction } from '@/services/act/actClient'
import { shortGoal } from '@/workspace/box/panelTitle'
import { Button, Text } from '@/workspace/kit'

const WAITING = '#fcd34d'

function QuestionRing() {
  return (
    <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden className="flex-none">
      <circle cx="14" cy="14" r="11" fill="none" stroke={WAITING} strokeWidth="2.5" />
      <text x="14" y="18.5" textAnchor="middle" fill={WAITING} fontSize="13" fontWeight="700">
        ?
      </text>
    </svg>
  )
}

function Choices({ card }: { card: TaskCard }) {
  const choices = card.question?.choices ?? []
  if (choices.length === 0) {
    return (
      <Text variant="meta" tone="faint">
        Just tell Bui your answer
      </Text>
    )
  }
  return (
    <span className="flex flex-wrap gap-2">
      {choices.map((choice, index) => (
        <Button
          key={choice}
          variant={index === 0 ? 'primary' : 'outline'}
          className="min-w-[96px] flex-1 justify-center text-center"
          onClick={() => sendCardAction(card.taskId, 'answer', choice)}
        >
          {choice}
        </Button>
      ))}
    </span>
  )
}

export function NeedsYouCard({ card }: { card: TaskCard }) {
  return (
    <div className="pointer-events-auto flex w-[320px] flex-col gap-3 rounded-[24px] border border-solid border-white/10 bg-black px-[18px] py-4 text-white shadow-[0_18px_44px_rgba(0,0,0,0.28)]">
      <span className="flex items-center gap-2.5">
        <QuestionRing />
        <Text variant="subtitle" tone="strong" className="flex-1 truncate">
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
