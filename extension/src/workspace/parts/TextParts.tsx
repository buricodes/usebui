import { accentAt, Surface, Text } from '../kit'
import { RichText } from './RichText'
import type { PartViewProps } from './panelPart'

const CALLOUT_TONES = {
  tip: { label: 'Tip', colour: '#F5D33F' },
  note: { label: 'Note', colour: '#7CC7EE' },
  warning: { label: 'Heads up', colour: '#F79E6D' },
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
      className="text-pretty"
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
    <Surface tint={tone.colour} className="min-h-0 flex-1 gap-[5px]">
      <Text variant="smallEmphasis" style={{ color: tone.colour }}>
        {tone.label}
      </Text>
      <Text variant="small" tone="soft">
        <RichText text={part.text} />
      </Text>
    </Surface>
  )
}
