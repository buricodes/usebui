import { listen } from '@/messaging'
import { BUI_TRACK_MESSAGE } from '@/services/analytics/protocol'

import { analyticsId, capture } from '../analytics/posthog'

const UNINSTALL_URL = 'https://usebui.com/?uninstalled=1'

async function setUninstallPage() {
  const id = encodeURIComponent(await analyticsId())
  await chrome.runtime.setUninstallURL(`${UNINSTALL_URL}&bui_id=${id}`).catch(() => undefined)
}

function onInstalled(details: chrome.runtime.InstalledDetails) {
  if (details.reason === 'install') void capture('extension_installed')
  if (details.reason === 'update') {
    void capture('extension_updated', { previous_version: details.previousVersion ?? '' })
  }
  void setUninstallPage()
}

export function registerAnalyticsHandlers() {
  chrome.runtime.onInstalled.addListener(onInstalled)
  chrome.runtime.onStartup.addListener(() => void setUninstallPage())
  listen(BUI_TRACK_MESSAGE, (message) => {
    void capture(message.event, message.props)
    return undefined
  })
}
