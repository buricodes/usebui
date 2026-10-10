import { warmClerkClient } from './clerkAuth'
import { registerAnnotateHandler } from './annotateCapture'
import { registerDiscoveryHandlers } from './discovery'
import { registerBackendHandlers } from './handlers/backend'
import { registerDevtoolsHandlers } from './handlers/devtools'
import { registerJourneyHandlers } from './handlers/journey'
import { registerMicHandlers } from './handlers/mic'
import { registerStoreHandlers } from './handlers/stores'
import { registerTrustedInputHandlers } from './handlers/trustedInput'
import { registerResearchHandlers } from './handlers/research'
import { registerTurnHandler } from './handlers/turn'
import { registerLocateHandler } from './locate'
import { registerOffscreenHandler } from './offscreen'
import { registerPanelShortcut } from './panelShortcut'
import { registerPanelHandler } from './panelStream'
import { registerMemoryTabCleanup } from './stores/conversationMemoryStore'
import { registerConversationTabCleanup } from './stores/savedConversationStore'
import { registerPendingReplyTabCleanup } from './stores/pendingReplyStore'
import { registerTabCleanup } from './stores/taskStore'

warmClerkClient()

registerTabCleanup()
registerMemoryTabCleanup()
registerConversationTabCleanup()
registerPendingReplyTabCleanup()
registerAnnotateHandler()
registerPanelHandler()
registerPanelShortcut()
registerDiscoveryHandlers()
registerLocateHandler()
registerBackendHandlers()
registerDevtoolsHandlers()
registerStoreHandlers()
registerTurnHandler()
registerMicHandlers()
registerJourneyHandlers()
registerTrustedInputHandlers()
registerResearchHandlers()
registerOffscreenHandler()
