import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { runTurn } from '@/background/backend/runTurn'
import { BUI_TURN_ABORT_MESSAGE, BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE } from '@/services/turn'
import type { TurnEvent, TurnMessageRequest } from '@/services/turn'
import { listen, notifyTab } from '@/messaging'

const activeTurns = new Map<number, { turnId: string; controller: AbortController }>()

function turnForm(message: TurnMessageRequest): FormData {
  const formData = new FormData()
  if (message.audio && message.contentType) {
    formData.set(
      'audio',
      new Blob([base64ToArrayBuffer(message.audio)], { type: message.contentType }),
    )
  }
  formData.set('payload', JSON.stringify(message.payload))
  return formData
}

function abortTurnInTab(tabId: number) {
  activeTurns.get(tabId)?.controller.abort()
  activeTurns.delete(tabId)
}

export function registerTurnHandler() {
  chrome.tabs.onRemoved.addListener(abortTurnInTab)

  listen(BUI_TURN_ABORT_MESSAGE, (_message, sender) => {
    if (sender.tab?.id !== undefined) abortTurnInTab(sender.tab.id)
  })

  listen(BUI_TURN_MESSAGE, (message, sender) => {
    const tabId = sender.tab?.id
    if (tabId === undefined) return

    abortTurnInTab(tabId)
    const controller = new AbortController()
    activeTurns.set(tabId, { turnId: message.turnId, controller })

    const relay = (event: TurnEvent) => {
      notifyTab(tabId, { type: BUI_TURN_EVENT_MESSAGE, turnId: message.turnId, ...event })
    }

    void runTurn(turnForm(message), relay, controller.signal).then((outcome) => {
      if (activeTurns.get(tabId)?.turnId === message.turnId) activeTurns.delete(tabId)
      if (outcome.kind === 'done') return
      if (outcome.error.reason === 'cancelled') relay({ event: 'turn.cancelled', data: null })
      else relay({ event: 'turn.failed', data: outcome.error })
    })
  })
}
