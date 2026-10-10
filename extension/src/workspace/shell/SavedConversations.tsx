import type { ConversationList } from '@/services/conversations/protocol'
import type { SavedConversation } from '@/session/savedConversation'

import { accentAt } from '../kit'
import { ConversationBadge } from './ConversationBadge'
import { EmptyNote } from './EmptyNote'
import { CONVERSATIONS_SECTION, conversationRowTarget } from '../panelPartElement'
import { KeptPanelRow } from './KeptPanelRow'
import { SidebarSection } from './SidebarSection'
import { siteIconFor } from './sidebarData'
import { timeAgo } from './timeAgo'

type SavedConversationsProps = {
  saved: ConversationList
  shownId: string | null
  onOpen: (id: string) => void
}

function titleOf(conversation: SavedConversation): string {
  return conversation.turns[0]?.user || conversation.title || conversation.host || 'Conversation'
}

function metaOf(conversation: SavedConversation, current: boolean): string {
  const when = current ? 'now' : timeAgo(conversation.updatedAt, Date.now())
  return [conversation.host, when].filter(Boolean).join(' · ')
}

export function SavedConversations({ saved, shownId, onOpen }: SavedConversationsProps) {
  return (
    <SidebarSection label={CONVERSATIONS_SECTION} count={saved.conversations.length}>
      {saved.conversations.length === 0 && (
        <EmptyNote>Conversations are kept here as you talk</EmptyNote>
      )}
      <div className="flex max-h-[264px] flex-col gap-[3px] overflow-y-auto">
        {saved.conversations.map((conversation, index) => (
          <KeptPanelRow
            key={conversation.id}
            title={titleOf(conversation)}
            meta={metaOf(conversation, conversation.id === saved.currentId)}
            leading={
              <ConversationBadge
                host={conversation.host}
                icon={siteIconFor(conversation.host)}
                tint={accentAt(index)}
              />
            }
            active={conversation.id === shownId}
            target={conversationRowTarget(conversation.id)}
            onPick={() => onOpen(conversation.id)}
          />
        ))}
      </div>
    </SidebarSection>
  )
}
