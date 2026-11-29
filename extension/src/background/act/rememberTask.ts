import { isActionLine } from '@/execution/fast/doneLog'
import { mergeConversationMemory } from '@/session/conversationMemory'
import type { ActTaskEnd } from '@/services/act/protocol'

import { loadMemory, saveMemory } from '../stores/conversationMemoryStore'
import type { ActTask } from './actTask'

const REMEMBERED_STEPS = 10

export async function rememberTask(task: ActTask, end: ActTaskEnd): Promise<void> {
  if (end.spoken.length === 0) return
  const handedOff =
    end.ending === 'handoff' ? [`${end.handoff ?? 'handoff'}: ${end.transcript}`] : []
  const did = [...task.done.filter(isActionLine), ...handedOff].slice(-REMEMBERED_STEPS)
  const exchange = {
    user: task.transcript,
    bui: end.spoken.join(' '),
    page: task.lastTitle,
    ...(did.length > 0 ? { did } : {}),
  }
  const latest = await loadMemory(task.tabId)
  await saveMemory(task.tabId, mergeConversationMemory(latest, exchange))
}
