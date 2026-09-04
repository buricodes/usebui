import { AGENT_NAMES } from '@/session/agentJob'
import type { OverlayIdentity, SavedDocItem, SkillItem, SourcePanelItem } from '@/types/overlay'

import { IdentityHeader } from './IdentityHeader'
import { SavedDocRow } from './SavedDocRow'
import { SectionLabel } from './SectionLabel'
import { SkillToggleRow } from './SkillToggleRow'
import { SourceRow } from './SourceRow'
import { TipCallout } from './TipCallout'

type LeftSidebarProps = {
  identity: OverlayIdentity
  sources: SourcePanelItem[]
  savedDocs: SavedDocItem[]
  skills: SkillItem[]
  tip: string
}

export function LeftSidebar({ identity, sources, savedDocs, skills, tip }: LeftSidebarProps) {
  return (
    <div className="box-border flex min-w-[150px] flex-[0_1_226px] flex-col gap-4 overflow-auto border-r border-white/10 bg-white/5 px-3.5 py-4">
      <IdentityHeader identity={identity} />

      <div className="flex flex-col gap-[3px]">
        <SectionLabel label="On this page" count={String(sources.length)} />
        {sources.map((item) => (
          <SourceRow key={item.name} item={item} />
        ))}
      </div>

      <div className="flex flex-col gap-[3px]">
        <SectionLabel label="Saved by Buddy" />
        {savedDocs.map((item) => (
          <SavedDocRow key={item.name} item={item} />
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <SectionLabel label="Skills" />
        {skills.map((item) => (
          <SkillToggleRow key={item.name} item={item} />
        ))}
      </div>

      <div className="flex flex-col gap-[3px]">
        <SectionLabel label="Agents" />
        {AGENT_NAMES.map((name) => (
          <div key={name} className="rounded-[9px] px-2 py-[7px] text-[12.5px] leading-none font-normal text-white/60">
            {name}
          </div>
        ))}
      </div>

      <div className="flex-1" />
      <TipCallout text={tip} />
    </div>
  )
}
