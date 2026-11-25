export const SESSION_STORAGE_KEYS = {
  discoveryWorkerWindow: 'bui.discovery.workerWindowId',
  memoryPrefix: 'bui-memory',
  conversationIdPrefix: 'bui-conversation-id',
} as const

export const LOCAL_STORAGE_KEYS = {
  micGrantedBefore: 'bui-mic-granted-before',
  dataConsent: 'bui-data-consent',
  savedConversations: 'bui-saved-conversations',
  chatLog: 'bui-chat-log',
} as const

export const PAGE_STORAGE_KEYS = {
  annotateDebug: 'buiAnnotateDebug',
} as const
