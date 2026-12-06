import { IS_DEVELOPMENT } from '@/lib/env'

import { warmClerkClient } from './clerkAuth'
import { registerAnnotateHandler } from './annotateCapture'
import { registerActHandlers } from './handlers/act'
import { registerAnalyticsHandlers } from './handlers/analytics'
import { registerChatHandlers } from './handlers/chat'
import { registerBackendHandlers } from './handlers/backend'
import { registerDevtoolsHandlers } from './handlers/devtools'
import { registerJourneyHandlers } from './handlers/journey'
import { registerMicHandlers } from './handlers/mic'
import { registerStoreHandlers } from './handlers/stores'
import { registerTrustedInputHandlers } from './handlers/trustedInput'
import { registerWelcomeHandlers } from './handlers/welcome'
import { registerResearchHandlers } from './handlers/research'
import { registerGesturePictureHandler } from './gesturePicture'
import { registerOffscreenHandler } from './offscreen'
import { registerPanelHandler } from './panelStream'
import { registerMemoryTabCleanup } from './stores/conversationMemoryStore'
import { dropSavedSpeech, registerConversationTabCleanup } from './stores/savedConversationStore'

warmClerkClient()

registerMemoryTabCleanup()
registerConversationTabCleanup()
chrome.runtime.onInstalled.addListener(() => void dropSavedSpeech())
registerAnalyticsHandlers()
registerAnnotateHandler()
registerPanelHandler()
registerGesturePictureHandler()
registerBackendHandlers()
registerDevtoolsHandlers()
registerStoreHandlers()
registerActHandlers()
registerChatHandlers()
registerMicHandlers()
registerJourneyHandlers()
if (IS_DEVELOPMENT) registerTrustedInputHandlers()
registerWelcomeHandlers()
registerResearchHandlers()
registerOffscreenHandler()
