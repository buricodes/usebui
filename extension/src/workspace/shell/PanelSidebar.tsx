import type { AgentJob } from '@/session/agentJob'
import type { Memory } from '@/types/api/models.generated'
import type { SignedInProfile } from '@/services/auth/protocol'
import type { ConversationList } from '@/services/conversations/protocol'

import { accentAt } from '../kit'
import type { PanelView } from '../panelRun'
import { ActiveAgents } from './ActiveAgents'
import { ActivePanelRow } from './ActivePanelRow'
import { IdentityHeader } from './IdentityHeader'
import { KeptPanelRow } from './KeptPanelRow'
import { PanelSources } from './PanelSources'
import { RememberedSection } from './RememberedSection'
import { SavedConversations } from './SavedConversations'
import { SidebarSection } from './SidebarSection'
import { PANELS_SECTION, panelRowTarget } from '../panelPartElement'
import { PanelGlyph } from './PanelGlyph'
import { panelGlyph, panelOutline, panelSources } from './sidebarData'

type PanelSidebarProps = {
  profile: SignedInProfile | null
  active: PanelView
  kept: PanelView[]
  agents: AgentJob[]
  saved: ConversationList
  shownConversationId: string | null
  onPick: (id: string) => void
  onOpenConversation: (id: string) => void
  memories: Memory[] | null
  memoryProblem: string | null
  shownGroup: string | null
  onOpenMemories: (groupId: string) => void
}

function partsMeta(view: PanelView): string {
  if (view.status === 'building') return 'writing now'
  if (view.status === 'failed') return 'did not finish'
  return `${view.parts.length} parts · ${view.source.host}`
}

export function PanelSidebar(props: PanelSidebarProps) {
  const { profile, active, kept, agents, onPick } = props
  const { source } = active
  return (
    <div className="box-border flex min-w-[150px] flex-[0_1_226px] flex-col gap-4 overflow-auto border-r border-white/10 bg-white/5 px-3.5 py-4">
      <IdentityHeader profile={profile} context={source.host || source.title} />

      <RememberedSection
        memories={props.memories}
        problem={props.memoryProblem}
        shownGroup={props.shownGroup}
        onOpen={props.onOpenMemories}
      />

      <SavedConversations
        saved={props.saved}
        shownId={props.shownGroup ? null : props.shownConversationId}
        onOpen={props.onOpenConversation}
      />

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

      <PanelSources rows={panelSources(active)} />

      <ActiveAgents agents={agents} />
    </div>
  )
}
