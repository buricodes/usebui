import type { TurnAction } from '@/ai/turnAction'
import type { FinalVerb } from '@/execution/safetyGate'
import { AGENT_NAMES } from '@/session/agentJob'
import type { AgentName } from '@/session/agentJob'

function isAgentName(value: unknown): value is AgentName {
  return typeof value === 'string' && (AGENT_NAMES as readonly string[]).includes(value)
}

const FINAL_VERBS: readonly FinalVerb[] = ['send', 'post', 'save', 'delete', 'invite']

function isFinalVerb(value: unknown): value is FinalVerb {
  return typeof value === 'string' && (FINAL_VERBS as readonly string[]).includes(value)
}

function parseValues(values: unknown): Record<string, string> {
  if (typeof values !== 'object' || values === null) return {}
  const entries = Object.entries(values).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== '',
  )
  return Object.fromEntries(entries)
}

export function parseTurnAction(parsed: unknown): TurnAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, text, goal, synonyms, values, finalAction, mode, agentName, jobId, taskType } =
    parsed as Record<string, unknown>

  if (type === 'reply' && typeof text === 'string') {
    return { type: 'reply', text }
  }
  if (
    type === 'background_task' &&
    isAgentName(agentName) &&
    typeof jobId === 'number' &&
    typeof taskType === 'string'
  ) {
    return { type: 'background_task', agentName, jobId, taskType }
  }
  if (type === 'doing' && typeof text === 'string' && typeof goal === 'string') {
    return {
      type: 'doing',
      text,
      goal,
      values: parseValues(values),
      finalAction: isFinalVerb(finalAction) ? finalAction : undefined,
      mode: mode === 'demo' ? 'demo' : undefined,
    }
  }
  if (type === 'annotate' && typeof goal === 'string') {
    return { type: 'annotate', text: typeof text === 'string' ? text : '', goal }
  }
  if (type === 'discover' && typeof text === 'string' && typeof goal === 'string') {
    const names = Array.isArray(synonyms)
      ? synonyms.filter((name): name is string => typeof name === 'string')
      : []
    return { type: 'discover', text, goal, synonyms: names }
  }
  return null
}
