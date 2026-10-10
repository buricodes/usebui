import { lazy, Suspense } from 'react'

import type { useBuiConversation } from '@/hooks/useBuiConversation'

const WorkspacePanel = lazy(() =>
  import('@/workspace/WorkspacePanel').then((module) => ({ default: module.WorkspacePanel })),
)

type PanelHostProps = {
  conversation: ReturnType<typeof useBuiConversation>
}

export function PanelHost({ conversation }: PanelHostProps) {
  const { panel, memories } = conversation
  if (!panel.isOpen || !panel.active) return null
  return (
    <Suspense fallback={null}>
      <WorkspacePanel
        active={panel.active}
        kept={panel.views}
        agents={conversation.activeAgents}
        saved={panel.saved}
        shownConversationId={panel.shownConversationId}
        onOpenConversation={panel.openConversation}
        onPick={panel.show}
        onAsk={conversation.askFromPanel}
        onSpeak={conversation.speakText}
        onRegenerate={panel.regenerate}
        onDismiss={panel.dismiss}
        raised={panel.raised}
        memories={memories.memories}
        memoryProblem={memories.problem}
        onForget={memories.forget}
      />
    </Suspense>
  )
}
