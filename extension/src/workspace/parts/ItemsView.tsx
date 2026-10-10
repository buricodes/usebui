import type { PanelItem } from '@/types/api/models.generated'

import { Chip, Figures, Text, textClass } from '../kit'
import { PanelImage } from './PanelImage'
import { RichText } from './RichText'
import type { PartViewProps } from './panelPart'

function ItemTitle({ item }: { item: PanelItem }) {
  if (!item.url)
    return (
      <Text variant="subtitle" tone="strong">
        {item.title}
      </Text>
    )
  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer"
      className={`${textClass('subtitle', 'strong')} underline decoration-white/30 underline-offset-4 hover:decoration-white`}
    >
      {item.title}
    </a>
  )
}

function ItemRow({ item }: { item: PanelItem }) {
  return (
    <div className="flex gap-4 border-b border-solid border-white/10 pb-5 last:border-b-0 last:pb-0">
      {item.image && (
        <PanelImage
          src={item.image}
          alt={item.title}
          className="h-[76px] w-[112px] flex-none rounded-lg"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-start justify-between gap-3">
          <ItemTitle item={item} />
          {item.chip && (
            <Chip tone="accent" className="flex-none">
              {item.chip}
            </Chip>
          )}
        </div>
        {item.text && (
          <Text as="p" variant="body" tone="body">
            <RichText text={item.text} />
          </Text>
        )}
        {item.facts && item.facts.length > 0 && <Figures figures={item.facts} className="pt-0.5" />}
      </div>
    </div>
  )
}

export function ItemsView({ part }: PartViewProps<'items'>) {
  return (
    <div className="flex flex-col gap-5">
      {part.items.map((item, index) => (
        <ItemRow key={`${index}-${item.title}`} item={item} />
      ))}
    </div>
  )
}
