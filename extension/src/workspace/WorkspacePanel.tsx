import { useState } from 'react'

import type { AgentJob } from '@/session/agentJob'
import type { Memory } from '@/types/api/models.generated'
import type { ConversationList } from '@/services/conversations/protocol'

import { Text } from './kit'
import { PanelActions } from './PanelActions'
import type { PanelView } from './panelRun'
import { PanelFlow } from './parts/PanelFlow'
import { PanelSkeleton, TrailingSkeleton } from './parts/PanelSkeleton'
import { ConversationColumn } from './shell/ConversationColumn'
import { memoryGroups } from './shell/memoryGroups'
import { MemoryPage } from './shell/MemoryPage'
import { PanelSidebar } from './shell/PanelSidebar'
import { PanelWindowControls } from './shell/PanelWindowControls'
import { useSignedInProfile } from './shell/useSignedInProfile'
import { WorkspaceWindow } from './shell/WorkspaceWindow'

type WorkspacePanelProps = {
  active: PanelView
  kept: PanelView[]
  agents: AgentJob[]
  saved: ConversationList
  shownConversationId: string | null
  onOpenConversation: (id: string) => void
  onPick: (id: string) => void
  onAsk: (text: string) => void
  onSpeak: (text: string) => void
  onRegenerate: () => void
  onDismiss: () => void
  raised?: number
  memories: Memory[] | null
  memoryProblem?: string | null
  onForget: (id: number) => void
}

function PanelBody({
  active,
  onAsk,
  onSpeak,
  onRegenerate,
}: Pick<WorkspacePanelProps, 'active' | 'onAsk' | 'onSpeak' | 'onRegenerate'>) {
  if (active.parts.length === 0 && active.status === 'building' && !active.pending) {
    return <PanelSkeleton goal={active.goal} activity={active.activity} />
  }
  if (active.parts.length === 0 && !active.pending) {
    return (
      <>
        <Text as="p" variant="body" tone="muted" className="mx-auto w-full max-w-[820px]">
          Couldn't put that together. Ask again, or press regenerate.
        </Text>
        <PanelActions view={active} onSpeak={onSpeak} onRegenerate={onRegenerate} />
      </>
    )
  }
  return (
    <>
      <PanelFlow
        parts={active.parts}
        citations={active.citations}
        pending={active.pending}
        onAsk={onAsk}
      />
      {active.status === 'failed' && (
        <Text as="p" variant="small" tone="muted" className="mx-auto mt-4 w-full max-w-[820px]">
          This stopped partway. Press regenerate to try again.
        </Text>
      )}
      {active.status === 'building' && !active.pending && (
        <div className="mx-auto mt-4 w-full max-w-[820px]">
          <TrailingSkeleton activity={active.activity} />
        </div>
      )}
      <PanelActions view={active} onSpeak={onSpeak} onRegenerate={onRegenerate} />
    </>
  )
}

export function WorkspacePanel(props: WorkspacePanelProps) {
  const { active, kept, onPick, onDismiss } = props
  const [conversationOpen, setConversationOpen] = useState(false)
  const profile = useSignedInProfile()
  const [memoryView, setMemoryView] = useState<{ group: string; over: string } | null>(null)
  const shownGroup = memoryGroups(props.memories ?? []).find(
    (group) => memoryView?.over === active.id && group.id === memoryView.group,
  )
  const leaveMemories =
    <A extends unknown[]>(go: (...args: A) => void) =>
    (...args: A) => {
      setMemoryView(null)
      go(...args)
    }
  const hasConversation = active.conversation.length > 0

  return (
    <WorkspaceWindow
      busy={kept.some((view) => view.status === 'building')}
      raised={props.raised ?? 0}
    >
      {(minimize) => (
        <>
          <PanelWindowControls
            onClose={onDismiss}
            onMinimize={minimize}
            conversationOpen={conversationOpen && hasConversation}
            canShowConversation={hasConversation}
            onToggleConversation={() => setConversationOpen((open) => !open)}
          />
          <div className="flex min-h-0 flex-1">
            <PanelSidebar
              profile={profile}
              active={active}
              kept={kept}
              agents={props.agents}
              saved={props.saved}
              shownConversationId={props.shownConversationId}
              onPick={leaveMemories(onPick)}
              onOpenConversation={leaveMemories(props.onOpenConversation)}
              memories={props.memories}
              memoryProblem={props.memoryProblem ?? null}
              shownGroup={shownGroup?.id ?? null}
              onOpenMemories={(group) => setMemoryView({ group, over: active.id })}
            />
            <div className="flex min-w-0 flex-[2_1_520px] flex-col overflow-auto px-6 py-5">
              {shownGroup ? (
                <MemoryPage
                  group={shownGroup}
                  problem={props.memoryProblem ?? null}
                  onForget={props.onForget}
                />
              ) : (
                <PanelBody {...props} />
              )}
            </div>
            {conversationOpen && hasConversation && (
              <ConversationColumn
                turns={active.conversation}
                userName={profile?.name ?? 'You'}
                userImage={profile?.imageUrl}
              />
            )}
          </div>
        </>
      )}
    </WorkspaceWindow>
  )
}
