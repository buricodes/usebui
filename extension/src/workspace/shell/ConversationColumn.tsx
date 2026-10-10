import type { ConversationTurn } from '@/types/api/models.generated'

import { SectionLabel } from './SectionLabel'
import { TranscriptMessage } from './TranscriptMessage'

type ConversationColumnProps = {
  turns: ConversationTurn[]
  userName: string
  userImage?: string
}

export function ConversationColumn({ turns, userName, userImage }: ConversationColumnProps) {
  if (turns.length === 0) return null
  return (
    <div className="box-border flex min-w-[190px] flex-[0_1_300px] flex-col gap-4 overflow-auto border-l border-white/10 px-4 py-[18px]">
      <SectionLabel label="Said out loud" />
      {turns.flatMap((turn, index) => [
        <TranscriptMessage
          key={`${index}-user`}
          who={userName}
          text={turn.user}
          page={turn.page}
          imageUrl={userImage}
          fromBui={false}
        />,
        <TranscriptMessage key={`${index}-bui`} who="Bui" text={turn.bui} fromBui />,
      ])}
    </div>
  )
}
