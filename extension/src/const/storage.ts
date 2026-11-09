export const SESSION_STORAGE_KEYS = {
  discoveryWorkerWindow: 'bui.discovery.workerWindowId',
  taskPrefix: 'bui-task',
  memoryPrefix: 'bui-memory',
  pendingReplyPrefix: 'bui-pending-reply',
  conversationIdPrefix: 'bui-conversation-id',
} as const

export const LOCAL_STORAGE_KEYS = {
  discoveryAcquisitionModes: 'bui.discovery.acquisitionModes',
  agentJobs: 'bui-agent-jobs',
  micGrantedBefore: 'bui-mic-granted-before',
  dataConsent: 'bui-data-consent',
  savedConversations: 'bui-saved-conversations',
  siteRecipes: 'bui-site-recipes',
} as const

export const PAGE_STORAGE_KEYS = {
  annotateDebug: 'buiAnnotateDebug',
} as const
