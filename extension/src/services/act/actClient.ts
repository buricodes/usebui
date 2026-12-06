import { deviceOf } from '@/lib/device'
import { notify, trySend } from '@/messaging'
import type { ConversationTurn, Gesture, SpokenActivity } from '@/types/api/models.generated'

import type { TaskCard } from '@/execution/fast/taskCards'

import type { CardAction } from './protocol'
import {
  BUI_ACT_ABORT_MESSAGE,
  BUI_ACT_CARD_ACTION_MESSAGE,
  BUI_ACT_CARDS_REQUEST_MESSAGE,
  BUI_ACT_PAUSE_MESSAGE,
  BUI_ACT_START_MESSAGE,
  BUI_ACT_TARGET_CLICK_MESSAGE,
} from './protocol'

type StartExtras = {
  recentTurns?: ConversationTurn[]
  gestures: Gesture[]
  activity?: SpokenActivity
}

export async function startFastTask(
  transcript: string,
  { recentTurns, gestures, activity }: StartExtras,
): Promise<boolean> {
  const device = deviceOf(navigator.userAgent)
  const started = await trySend({
    type: BUI_ACT_START_MESSAGE,
    transcript,
    recentTurns,
    gestures: gestures.length > 0 ? gestures : undefined,
    activity,
    device,
  })
  return started ?? false
}

export function abortFastTask(): void {
  notify({ type: BUI_ACT_ABORT_MESSAGE })
}

export function pauseFastTask(reason: 'hush' | 'takeover'): void {
  notify({ type: BUI_ACT_PAUSE_MESSAGE, reason })
}

export function reportTargetClick(hit: boolean): void {
  notify({ type: BUI_ACT_TARGET_CLICK_MESSAGE, hit })
}

export async function requestCards(): Promise<TaskCard[]> {
  return (await trySend({ type: BUI_ACT_CARDS_REQUEST_MESSAGE })) ?? []
}

export function sendCardAction(taskId: string, action: CardAction, text?: string): void {
  notify({ type: BUI_ACT_CARD_ACTION_MESSAGE, taskId, action, text })
}
