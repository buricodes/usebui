import { Text } from '../kit'
import { Avatar } from './Avatar'
import { BuiMark } from './BuiMark'

type TranscriptMessageProps = {
  who: string
  text: string
  page?: string
  fromBui: boolean
  imageUrl?: string
}

const MARK_SIZE = 22

export function TranscriptMessage({ who, text, page, fromBui, imageUrl }: TranscriptMessageProps) {
  return (
    <div className="flex flex-none items-start gap-2.5">
      {fromBui ? (
        <BuiMark size={MARK_SIZE} />
      ) : (
        <Avatar name={who} colour="#7CC7EE" size={MARK_SIZE} imageUrl={imageUrl} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Text variant="smallEmphasis" tone={fromBui ? 'strong' : 'soft'} className="truncate">
          {who}
        </Text>
        <Text variant="body" tone="body" className="text-pretty">
          {text}
        </Text>
        {page && (
          <Text variant="meta" tone="faint" className="pt-0.5">
            {page}
          </Text>
        )}
      </div>
    </div>
  )
}
