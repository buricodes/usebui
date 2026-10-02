import { describeException } from '@/lib/backendError'
import { base64ToArrayBuffer } from '@/lib/audioEncoding'
import { pushDebugLogs } from '@/lib/debugLog'
import { BUI_TURN_EVENT_MESSAGE, BUI_TURN_MESSAGE, runTurn } from '@/services/turn'
import type { TurnMessageRequest } from '@/services/turn'

import { onMessage } from '../messaging'

const TURN_FORM_FIELDS = [
  'sttProvider',
  'transcript',
  'clientSttMs',
  'context',
  'lastInteraction',
  'plan',
  'gestureCandidates',
  'journey',
  'historySummary',
  'recentTurns',
  'pendingReply',
  'pageChanges',
  'proactive',
  'pendingJobId',
] as const

let activeTurnController: AbortController | null = null

function turnForm(message: TurnMessageRequest): FormData {
  const formData = new FormData()
  if (message.audio && message.contentType) {
    formData.set(
      'audio',
      new Blob([base64ToArrayBuffer(message.audio)], { type: message.contentType }),
    )
  }
  for (const field of TURN_FORM_FIELDS) {
    const value = message[field]
    if (value) formData.set(field, value)
  }
  return formData
}

export function registerTurnHandler() {
  onMessage<TurnMessageRequest>(BUI_TURN_MESSAGE, (message, sender) => {
    const tabId = sender.tab?.id
    if (tabId === undefined) return

    activeTurnController?.abort()
    const controller = new AbortController()
    activeTurnController = controller

    const relay = (event: string, data: unknown) => {
      chrome.tabs
        .sendMessage(tabId, { type: BUI_TURN_EVENT_MESSAGE, turnId: message.turnId, event, data })
        .catch((error) =>
          pushDebugLogs([`[turn] relay to tab failed: ${describeException(error)}`]),
        )
    }

    runTurn(turnForm(message), relay, controller.signal).then((outcome) => {
      if (outcome.kind === 'failed' && outcome.error.reason !== 'cancelled') {
        relay('turn.failed', outcome.error)
      }
    })
  })
}
