import { listenFromTab } from '@/messaging'
import { BUI_TRUSTED_INPUT_MESSAGE } from '@/services/trustedInput/protocol'

import { runTrustedInput, watchForCancel } from '../trustedInput/session'

export function registerTrustedInputHandlers() {
  if (chrome.debugger) watchForCancel()
  listenFromTab(BUI_TRUSTED_INPUT_MESSAGE, (message, tabId) =>
    runTrustedInput(tabId, message.steps),
  )
}
