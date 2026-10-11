import { deviceOf } from '@/lib/device'
import type { RecordedTurn } from '@/liveChanges/journeyRecorder'
import { BUI_TURN_MESSAGE } from '@/services/turn/protocol'
import type { TurnMessageRequest } from '@/services/turn/protocol'
import type { ConversationMemory } from '@/session/conversationMemory'
import type {
  BrowserContext,
  GestureCandidate,
  KeptPanel,
  PendingReply,
  TaskFollowUp,
  TurnPayload,
} from '@/types/api/models.generated'

export type TurnSource =
  | { kind: 'proactive' }
  | { kind: 'transcript'; transcript: string; sttMs?: number }
  | { kind: 'audio'; audio: string; contentType: string }

type TurnRequestInput = {
  turnId: string
  source: TurnSource
  context: BrowserContext
  memory: ConversationMemory | null
  gestureCandidates: GestureCandidate[]
  pendingReply: PendingReply | null
  recorded: RecordedTurn
  pendingJobId?: number
  followUp?: TaskFollowUp
  panels?: KeptPanel[]
}

function nonEmpty<T>(list: T[] | undefined): T[] | undefined {
  return list && list.length > 0 ? list : undefined
}

export function buildTurnRequest(input: TurnRequestInput): TurnMessageRequest {
  const { memory, recorded, source } = input
  const payload: TurnPayload = {
    context: input.context,
    lastInteraction: memory?.lastTask,
    gestureCandidates: nonEmpty(input.gestureCandidates),
    historySummary: memory?.summary || undefined,
    recentTurns: nonEmpty(memory?.recentTurns),
    pendingReply: input.pendingReply ?? undefined,
    pageChanges: nonEmpty(recorded.pageChanges),
    journey: nonEmpty(recorded.journey),
    pendingJobId: input.pendingJobId,
    followUp: input.followUp,
    panels: nonEmpty(input.panels),
    device: deviceOf(navigator.userAgent),
  }
  const base = { type: BUI_TURN_MESSAGE, turnId: input.turnId } as const

  switch (source.kind) {
    case 'proactive':
      return { ...base, payload: { ...payload, proactive: true } }
    case 'transcript':
      return {
        ...base,
        payload: { ...payload, transcript: source.transcript, clientSttMs: source.sttMs },
      }
    case 'audio':
      return { ...base, payload, audio: source.audio, contentType: source.contentType }
  }
}
