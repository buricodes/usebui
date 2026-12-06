import { listen } from '@/messaging'
import { BUI_OPEN_WELCOME_MESSAGE } from '@/services/consent/protocol'

function openWelcome() {
  void chrome.runtime.openOptionsPage()
}

export function registerWelcomeHandlers() {
  chrome.action.onClicked.addListener(openWelcome)
  listen(BUI_OPEN_WELCOME_MESSAGE, () => {
    openWelcome()
    return undefined
  })
}
