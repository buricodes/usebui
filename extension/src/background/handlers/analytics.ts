import { listen } from '@/messaging'
import { BUI_TRACK_MESSAGE } from '@/services/analytics/protocol'
import { hasConsent } from '@/services/consent/consent'

import { analyticsId, capture, noteInstallPending } from '../analytics/posthog'

const UNINSTALL_URL = 'https://usebui.com/?uninstalled=1'

/** The uninstall page only learns who left once the user agreed to usage stats. */
async function setUninstallPage(justAgreed = false) {
  const agreed = justAgreed || (await hasConsent())
  const id = agreed ? `&bui_id=${encodeURIComponent(await analyticsId())}` : ''
  await chrome.runtime.setUninstallURL(`${UNINSTALL_URL}${id}`).catch(() => undefined)
}

function onInstalled(details: chrome.runtime.InstalledDetails) {
  // Sent once the user agrees on the welcome page (see capture).
  if (details.reason === 'install') void noteInstallPending()
  if (details.reason === 'update') {
    void capture('extension_updated', { previous_version: details.previousVersion ?? '' })
  }
  void setUninstallPage()
}

export function registerAnalyticsHandlers() {
  chrome.runtime.onInstalled.addListener(onInstalled)
  chrome.runtime.onStartup.addListener(() => void setUninstallPage())
  listen(BUI_TRACK_MESSAGE, (message) => {
    void capture(message.event, message.props).then(() => {
      if (message.event === 'consent_agreed') void setUninstallPage(true)
    })
    return undefined
  })
}
