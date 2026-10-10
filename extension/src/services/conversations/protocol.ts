import type { SavedConversation, SavedPanel } from '@/session/savedConversation'

export const BUI_SAVE_PANEL_MESSAGE = 'bui/save-panel'
export const BUI_LIST_CONVERSATIONS_MESSAGE = 'bui/list-conversations'

export type SavePanelRequest = {
  type: typeof BUI_SAVE_PANEL_MESSAGE
  panel: SavedPanel
}

export type ListConversationsRequest = {
  type: typeof BUI_LIST_CONVERSATIONS_MESSAGE
}

export type ConversationList = {
  conversations: SavedConversation[]
  currentId: string | null
}
