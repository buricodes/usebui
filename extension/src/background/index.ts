import { warmClerkClient } from './clerkAuth'
import { registerAnnotateHandler } from './annotateCapture'
import { registerDiscoveryHandlers } from './discovery'
import { registerBackendHandlers } from './handlers/backend'
import { registerJourneyHandlers } from './handlers/journey'
import { registerMicHandlers } from './handlers/mic'
import { registerStoreHandlers } from './handlers/stores'
import { registerTurnHandler } from './handlers/turn'
import { registerLocateHandler } from './locate'
import { registerOffscreenHandler } from './offscreen'
import { registerMemoryTabCleanup } from './stores/conversationMemoryStore'
import { registerPendingReplyTabCleanup } from './stores/pendingReplyStore'
import { registerTabCleanup } from './stores/taskStore'

chrome.runtime.onInstalled.addListener(() => {
  console.log('Bui background service worker started.')
})

warmClerkClient()

registerTabCleanup()
registerMemoryTabCleanup()
registerPendingReplyTabCleanup()
registerAnnotateHandler()
registerDiscoveryHandlers()
registerLocateHandler()
registerBackendHandlers()
registerStoreHandlers()
registerTurnHandler()
registerMicHandlers()
registerJourneyHandlers()
registerOffscreenHandler()
