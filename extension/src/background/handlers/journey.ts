import { BUI_JOURNEY_PAGE_MESSAGE, BUI_JOURNEY_TAKE_MESSAGE } from '@/services/journey/protocol'
import type { JourneyPageMessage, RecordedJourney, RecordedPage } from '@/services/journey/protocol'

import { onMessage } from '../messaging'

let startedAt = Date.now()
let pages = new Map<string, RecordedPage>()

export function resetJourney() {
  startedAt = Date.now()
  pages = new Map()
}

async function isInUse(tab: chrome.tabs.Tab | undefined): Promise<boolean> {
  if (!tab?.active) return false
  const focused = await chrome.windows.getLastFocused().catch(() => undefined)
  return focused?.id === tab.windowId
}

export function registerJourneyHandlers() {
  onMessage<JourneyPageMessage>(BUI_JOURNEY_PAGE_MESSAGE, (message, sender) => {
    void isInUse(sender.tab).then((inUse) => {
      if (inUse) pages.set(message.page.id, message.page)
    })
  })
  onMessage<{ type: typeof BUI_JOURNEY_TAKE_MESSAGE }>(BUI_JOURNEY_TAKE_MESSAGE, async () => {
    const journey: RecordedJourney = { startedAt, pages: [...pages.values()] }
    resetJourney()
    return journey
  })
}
