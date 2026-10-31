import { IS_DEVELOPMENT } from '@/lib/env'

import { warmClerkClient } from './clerkAuth'
import { registerAnnotateHandler } from './annotateCapture'
import { registerDiscoveryHandlers } from './discovery'
import { registerBackendHandlers } from './handlers/backend'
import { registerDevtoolsHandlers } from './handlers/devtools'
import { registerJourneyHandlers } from './handlers/journey'
import { registerMicHandlers } from './handlers/mic'
import { registerStoreHandlers } from './handlers/stores'
import { registerTrustedInputHandlers } from './handlers/trustedInput'
import { registerWelcomeHandlers } from './handlers/welcome'
import { registerResearchHandlers } from './handlers/research'
import { registerQuietResearchHandlers } from './handlers/quietResearch'
import { registerTurnHandler } from './handlers/turn'
import { registerGesturePictureHandler } from './gesturePicture'
import { registerLocateHandler } from './locate'
import { registerOffscreenHandler } from './offscreen'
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
registerDiscoveryHandlers()
registerLocateHandler()
registerGesturePictureHandler()
registerBackendHandlers()
registerDevtoolsHandlers()
registerStoreHandlers()
registerTurnHandler()
registerMicHandlers()
registerJourneyHandlers()
if (IS_DEVELOPMENT) registerTrustedInputHandlers()
registerWelcomeHandlers()
registerResearchHandlers()
registerQuietResearchHandlers()
registerOffscreenHandler()
