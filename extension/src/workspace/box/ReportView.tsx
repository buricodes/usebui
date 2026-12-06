import type { ComponentType } from 'react'

import { Icon, Text } from '../kit'
import { CitationsContext } from '../parts/cite/citationsContext'
import type { PanelPart, PartViewProps } from '../parts/panelPart'
import { PART_VIEWS } from '../parts/partViews'
import type { CardImage } from '@/execution/fast/taskCards'

import { reportParts, withGallery } from './reportParts'
import { sectionIconPath } from './sectionIcon'

function SectionHeading({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2.5 pt-2">
      <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-white/6 text-[#ff9061]">
        <Icon size={15}>
          <path d={sectionIconPath(text)} />
        </Icon>
      </span>
      <Text as="h3" variant="subtitle" tone="strong">
        {text}
      </Text>
    </div>
  )
}

function PartView({ part }: { part: PanelPart }) {
  if (part.kind === 'heading') return <SectionHeading text={part.text} />
  const View = PART_VIEWS[part.kind] as ComponentType<PartViewProps<typeof part.kind>>
  return <View part={part} position={0} onAsk={() => undefined} />
}

export function ReportView({ report, images }: { report: string; images?: CardImage[] }) {
  return (
    <CitationsContext.Provider value={{}}>
      <div className="flex flex-col gap-4 select-text">
        {withGallery(reportParts(report), images).map((part, index) => (
          <PartView key={index} part={part} />
        ))}
      </div>
    </CitationsContext.Provider>
  )
}
