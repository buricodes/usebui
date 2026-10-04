import type { TranscriptEntry } from '@/types/workspace'
import { Chip } from '@/workspace/cards/Chip'
import { SectionLabel } from '@/workspace/cards/SectionLabel'

import { TranscriptMessage } from './TranscriptMessage'

type RightSidebarProps = {
  transcript: TranscriptEntry[]
  prompts: string[]
}

export function RightSidebar({ transcript, prompts }: RightSidebarProps) {
  return (
    <div className="box-border flex min-w-[190px] flex-[1_1_300px] flex-col gap-2.5 overflow-auto border-l border-white/10 px-4 py-[18px]">
      <SectionLabel label="Said out loud" />
      {transcript.map((entry, index) => (
        <TranscriptMessage key={index} entry={entry} />
      ))}

      <div className="flex flex-none flex-col gap-[7px] pt-1">
        <SectionLabel label="Try asking" />
        {prompts.map((prompt) => (
          <Chip
            key={prompt}
            background="rgba(255,255,255,.06)"
            textColor="rgba(255,255,255,.78)"
            outline
            pill={false}
          >
            {prompt}
          </Chip>
        ))}
      </div>
    </div>
  )
}
