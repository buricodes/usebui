import type { ResolvedAction } from '@/ai/buiAction'
import type { TurnAction } from '@/ai/turnAction'
import { AGENT_NAMES } from '@/session/agentJob'
import type { AgentName } from '@/session/agentJob'

function isAgentName(value: unknown): value is AgentName {
  return typeof value === 'string' && (AGENT_NAMES as readonly string[]).includes(value)
}

export function parseBuiAction(parsed: unknown): ResolvedAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, target, value, query, text, plan, agentName, jobId, taskType } = parsed as Record<
    string,
    unknown
  >

  const parsedPlan =
    Array.isArray(plan) && plan.every((step) => typeof step === 'string')
      ? (plan as string[])
      : undefined

  if ((type === 'point' || type === 'scroll' || type === 'click') && typeof target === 'string') {
    return { action: { type, target }, plan: parsedPlan }
  }
  if (type === 'fill' && typeof target === 'string' && typeof value === 'string') {
    return { action: { type: 'fill', target, value }, plan: parsedPlan }
  }
  if (type === 'autofill') return { action: { type: 'autofill' }, plan: parsedPlan }
  if (type === 'search' && typeof query === 'string') {
    return { action: { type: 'search', query }, plan: parsedPlan }
  }
  if (type === 'reply' && typeof text === 'string') {
    return { action: { type: 'reply', text }, plan: parsedPlan }
  }
  if (
    type === 'background_task' &&
    isAgentName(agentName) &&
    typeof jobId === 'number' &&
    typeof taskType === 'string'
  ) {
    return { action: { type: 'background_task', agentName, jobId, taskType }, plan: parsedPlan }
  }
  return null
}

export function parseTurnAction(parsed: unknown): TurnAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, text, goal, synonyms, agentName, jobId, taskType } = parsed as Record<
    string,
    unknown
  >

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
    return { type: 'doing', text, goal }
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
