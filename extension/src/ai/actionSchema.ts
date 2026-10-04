import { FINAL_VERBS } from '@/ai/turnAction'
import type { TurnAction } from '@/ai/turnAction'
import { AGENT_NAMES } from '@/session/agentJob'

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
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
  const {
    type,
    text,
    goal,
    synonyms,
    values,
    finalAction,
    mode,
    answerAfter,
    agentName,
    jobId,
    taskType,
  } = parsed as Record<string, unknown>

  if (type === 'reply' && typeof text === 'string') {
    return { type: 'reply', text }
  }
  if (
    type === 'background_task' &&
    isOneOf(AGENT_NAMES, agentName) &&
    typeof jobId === 'number' &&
    typeof taskType === 'string'
  ) {
    return { type: 'background_task', agentName, jobId, taskType }
  }
  if (type === 'doing' && typeof goal === 'string') {
    return {
      type: 'doing',
      text: typeof text === 'string' ? text : '',
      goal,
      values: parseValues(values),
      finalAction: isOneOf(FINAL_VERBS, finalAction) ? finalAction : undefined,
      mode: mode === 'demo' ? 'demo' : undefined,
      answerAfter:
        typeof answerAfter === 'string' && answerAfter.trim() !== '' ? answerAfter : undefined,
    }
  }
  if (type === 'annotate' && typeof goal === 'string') {
    return { type: 'annotate', text: typeof text === 'string' ? text : '', goal }
  }
  if (type === 'discover' && typeof goal === 'string') {
    const names = Array.isArray(synonyms)
      ? synonyms.filter((name): name is string => typeof name === 'string')
      : []
    return { type: 'discover', text: typeof text === 'string' ? text : '', goal, synonyms: names }
  }
  return null
}
