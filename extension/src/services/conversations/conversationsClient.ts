import { trySend } from '@/messaging'
import type { SavedPanel } from '@/session/savedConversation'

import { BUI_LIST_CONVERSATIONS_MESSAGE, BUI_SAVE_PANEL_MESSAGE } from './protocol'
import type { ConversationList } from './protocol'

export async function savePanel(panel: SavedPanel): Promise<void> {
  await trySend({ type: BUI_SAVE_PANEL_MESSAGE, panel })
}

export async function listConversations(): Promise<ConversationList> {
  return (
    (await trySend({ type: BUI_LIST_CONVERSATIONS_MESSAGE })) ?? {
      conversations: [],
      currentId: null,
    }
  )
}
