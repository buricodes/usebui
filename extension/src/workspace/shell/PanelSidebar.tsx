import type { AgentJob } from '@/session/agentJob'
import type { Memory } from '@/types/api/models.generated'

import { accentAt } from '../kit'
import type { PanelView } from '../panelRun'
import { ActiveAgents } from './ActiveAgents'
import { ActivePanelRow } from './ActivePanelRow'
import { KeptPanelRow } from './KeptPanelRow'
import { RememberedSection } from './RememberedSection'
import { SidebarSection } from './SidebarSection'
import { PANELS_SECTION, panelRowTarget } from '../panelPartElement'
import { PanelGlyph } from './PanelGlyph'
import { panelGlyph, panelOutline } from './sidebarData'

type PanelSidebarProps = {
  active: PanelView
  kept: PanelView[]
  agents: AgentJob[]
  onPick: (id: string) => void
  memories: Memory[] | null
  memoryProblem: string | null
  shownGroup: string | null
  onOpenMemories: (groupId: string) => void
}

function partsMeta(view: PanelView): string {
  if (view.status === 'building') return 'writing now'
  if (view.status === 'failed') return 'did not finish'
  return view.source.host || view.source.title
}

export function PanelSidebar(props: PanelSidebarProps) {
  const { active, kept, agents, onPick } = props
  return (
    <div className="box-border flex min-w-[150px] flex-[0_1_226px] flex-col gap-4 overflow-auto border-r border-white/10 bg-white/5 px-3.5 py-4">
      <SidebarSection label={PANELS_SECTION} count={kept.length}>
        {[...kept].reverse().map((view, index) => {
          const row = {
            title: view.goal,
            meta: partsMeta(view),
            leading: <PanelGlyph kind={panelGlyph(view.parts)} tint={accentAt(index)} />,
            target: panelRowTarget(view.id),
            onPick: () => onPick(view.id),
          }
          return view.id === active.id && !props.shownGroup ? (
            <ActivePanelRow key={view.id} {...row} outline={panelOutline(view.parts)} />
          ) : (
            <KeptPanelRow key={view.id} {...row} active={false} />
          )
        })}
      </SidebarSection>

      <ActiveAgents agents={agents} />

      <RememberedSection
        memories={props.memories}
        problem={props.memoryProblem}
        shownGroup={props.shownGroup}
        onOpen={props.onOpenMemories}
      />
    </div>
  )
}
