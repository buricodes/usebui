import type { ComponentType } from 'react'

import type { Citations, PendingPart } from '../panelRun'
import { CitationsContext } from './cite/citationsContext'
import { groupParts, groupStarts } from './groupParts'
import type { PartGroup } from './groupParts'
import type { PanelPart, PartViewProps } from './panelPart'
import { PartBoundary } from './PartBoundary'
import { PartPlaceholder } from './PartPlaceholder'
import { PART_VIEWS } from './partViews'

type PanelFlowProps = {
  parts: PanelPart[]
  citations: Citations
  pending?: PendingPart
  onAsk: (text: string) => void
}

type PartViewArgs = { part: PanelPart; position: number; onAsk: (text: string) => void }

function PartView({ part, position, onAsk }: PartViewArgs) {
  const View = PART_VIEWS[part.kind] as ComponentType<PartViewProps<typeof part.kind>>
  return (
    <PartBoundary kind={part.kind} content={part}>
      <View part={part} position={position} onAsk={onAsk} />
    </PartBoundary>
  )
}

const GROUP_CLASS = 'bui-fade-in-up relative focus-within:z-30 hover:z-30'

type FlowArgs = { onAsk: (text: string) => void; start: number }

function groupEntry(group: PartGroup, index: number, { onAsk, start }: FlowArgs) {
  if (group.kind === 'single') {
    return (
      <div key={index} className={GROUP_CLASS} data-part-index={start}>
        <PartView part={group.part} position={0} onAsk={onAsk} />
      </div>
    )
  }
  return (
    <div
      key={index}
      className={`${GROUP_CLASS} grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3`}
    >
      {group.parts.map((part, partIndex) => (
        <div key={partIndex} data-part-index={start + partIndex} className="flex min-w-0">
          <PartView part={part} position={partIndex} onAsk={onAsk} />
        </div>
      ))}
    </div>
  )
}

function pendingEntry(pending: PendingPart, index: number, { onAsk }: Omit<FlowArgs, 'start'>) {
  return (
    <div key={index} className={GROUP_CLASS}>
      {pending.part ? (
        <PartView part={pending.part} position={0} onAsk={onAsk} />
      ) : (
        <PartPlaceholder kind={pending.kind} />
      )}
    </div>
  )
}

export function PanelFlow({ parts, citations, pending, onAsk }: PanelFlowProps) {
  const groups = groupParts(parts)
  const starts = groupStarts(groups)
  const entries = groups.map((group, index) =>
    groupEntry(group, index, { onAsk, start: starts[index] ?? 0 }),
  )
  if (pending) entries.push(pendingEntry(pending, groups.length, { onAsk }))
  return (
    <CitationsContext.Provider value={citations}>
      <div
        data-panel-flow
        className="mx-auto flex w-full max-w-[820px] flex-col gap-4 [&>*:first-child_h3]:pt-0"
      >
        {entries}
      </div>
    </CitationsContext.Provider>
  )
}
