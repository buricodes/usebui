import { notifyTab } from '@/messaging'
import { BUI_TOGGLE_PANEL_MESSAGE, OPEN_PANEL_COMMAND } from '@/services/panel/protocol'

async function activeTabId(tab?: chrome.tabs.Tab): Promise<number | undefined> {
  if (tab?.id !== undefined) return tab.id
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true })
  return active?.id
}

export function registerPanelShortcut() {
  chrome.commands.onCommand.addListener((command, tab) => {
    if (command !== OPEN_PANEL_COMMAND) return
    void activeTabId(tab).then((tabId) => {
      if (tabId !== undefined) notifyTab(tabId, { type: BUI_TOGGLE_PANEL_MESSAGE })
    })
  })
}
