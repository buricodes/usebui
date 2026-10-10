import { useState } from 'react'

import { Button, PANEL_SURFACE, Text } from '../kit'
import { choiceAnswer, togglePick } from './choiceAnswer'
import type { PartViewProps } from './panelPart'

function OptionMark({ checked, multiple }: { checked: boolean; multiple: boolean }) {
  const shape = multiple ? 'rounded-[4px]' : 'rounded-full'
  return (
    <span
      className={`grid h-[16px] w-[16px] flex-none place-items-center border-[1.5px] border-solid ${shape} ${checked ? 'border-white bg-white' : 'border-white/40'}`}
    >
      {checked && (
        <span className={`h-[6px] w-[6px] ${shape}`} style={{ background: PANEL_SURFACE }} />
      )}
    </span>
  )
}

export function ChoicesView({ part, onAsk }: PartViewProps<'choices'>) {
  const multiple = part.multiple ?? false
  const [picked, setPicked] = useState<string[]>([])
  const [sent, setSent] = useState(false)

  function send(answer: string[]) {
    if (answer.length === 0 || sent) return
    setSent(true)
    onAsk(choiceAnswer(part.question, answer))
  }

  function pick(option: string) {
    if (sent) return
    const next = togglePick(picked, option, multiple)
    setPicked(next)
    if (!multiple) send(next)
  }

  return (
    <div className="flex flex-col gap-1">
      <Text variant="emphasis" tone="strong" className="pb-2">
        {part.question}
      </Text>
      {part.options.map((option) => (
        <Button key={option} variant="option" disabled={sent} onClick={() => pick(option)}>
          <OptionMark checked={picked.includes(option)} multiple={multiple} />
          {option}
        </Button>
      ))}
      {multiple && !sent && (
        <Button
          variant="primary"
          className="mt-2"
          disabled={picked.length === 0}
          onClick={() => send(picked)}
        >
          Send
        </Button>
      )}
    </div>
  )
}

export function SuggestionsView({ part, onAsk }: PartViewProps<'suggestions'>) {
  return (
    <div className="flex flex-wrap gap-[7px] pt-0.5">
      {part.items.map((item) => (
        <Button key={item} variant="chip" onClick={() => onAsk(item)}>
          {item}
        </Button>
      ))}
    </div>
  )
}
