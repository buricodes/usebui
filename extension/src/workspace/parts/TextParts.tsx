import { accentAt, Icon, Text } from '../kit'
import { RichText } from './RichText'
import type { PartViewProps } from './panelPart'

const CALLOUT_TONES = {
  tip: {
    label: 'Worth knowing',
    colour: '#FF9061',
    icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  },
  note: {
    label: 'Note',
    colour: '#A5B4FC',
    icon: 'M12 8v.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  },
  warning: { label: 'Careful', colour: '#FCA5A5', icon: 'M12 4 2.5 20h19zM12 10v4M12 17.5v.01' },
}

export function HeadingView({ part }: PartViewProps<'heading'>) {
  return (
    <Text as="h3" variant="title" tone="strong" className="pt-4">
      {part.text}
    </Text>
  )
}

export function ParagraphView({ part }: PartViewProps<'paragraph'>) {
  return (
    <Text
      as="p"
      variant={part.lead ? 'lead' : 'body'}
      tone={part.lead ? 'strong' : 'body'}
      className="text-pretty whitespace-pre-line"
    >
      <RichText text={part.text} />
    </Text>
  )
}

export function ListView({ part }: PartViewProps<'list'>) {
  const Tag = part.ordered ? 'ol' : 'ul'
  return (
    <Tag
      className={`m-0 flex flex-col gap-1.5 pl-5 ${part.ordered ? 'list-decimal' : 'list-disc'}`}
    >
      {part.items.map((item, index) => (
        <li key={index} className="pl-1 marker:text-white/40">
          <Text variant="body" tone="body">
            <RichText text={item} />
          </Text>
        </li>
      ))}
    </Tag>
  )
}

export function PointsView({ part }: PartViewProps<'points'>) {
  return (
    <div className="flex flex-col gap-3">
      {part.items.map((point, index) => (
        <div key={`${index}-${point.label}`} className="flex items-start gap-3">
          <Text
            variant="smallEmphasis"
            className="min-w-16 flex-none"
            style={{ color: accentAt(index) }}
          >
            {point.label}
          </Text>
          <Text variant="small" tone="soft" className="flex-1">
            <RichText text={point.text} />
          </Text>
        </div>
      ))}
    </div>
  )
}

export function CalloutView({ part }: PartViewProps<'callout'>) {
  const tone = CALLOUT_TONES[part.tone]
  return (
    <div className="flex min-h-0 flex-1 items-start gap-3">
      <span
        className="grid h-[30px] w-[30px] flex-none place-items-center rounded-full"
        style={{ background: `${tone.colour}24`, color: tone.colour }}
      >
        <Icon size={15}>
          <path d={tone.icon} />
        </Icon>
      </span>
      <span className="flex flex-col gap-[3px] pt-[5px]">
        <Text variant="emphasis" tone="strong">
          {tone.label}
        </Text>
        <Text variant="body" tone="soft">
          <RichText text={part.text} />
        </Text>
      </span>
    </div>
  )
}
