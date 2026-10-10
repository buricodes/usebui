import type { AgentJob } from '@/session/agentJob'

import { Dot, Text } from '../kit'
import { EmptyNote } from './EmptyNote'
import { SidebarSection } from './SidebarSection'

const TASK_LABELS: Record<string, string> = {
  download_markdown: 'Saving the page as markdown',
}

export function ActiveAgents({ agents }: { agents: AgentJob[] }) {
  return (
    <SidebarSection label="Agents" count={agents.length}>
      {agents.length === 0 && <EmptyNote>No agents working right now</EmptyNote>}
      {agents.map((agent) => (
        <div key={agent.jobId} className="flex items-center gap-[9px] rounded-[9px] px-2 py-[7px]">
          <Dot blink />
          <span className="flex min-w-0 flex-col gap-[3px]">
            <Text variant="small" tone="body">
              {agent.agentName}
            </Text>
            <Text variant="meta" tone="faint" className="truncate">
              {TASK_LABELS[agent.taskType] ?? agent.stage ?? 'Working'}
            </Text>
          </span>
        </div>
      ))}
    </SidebarSection>
  )
}
