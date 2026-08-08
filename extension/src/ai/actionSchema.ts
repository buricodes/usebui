import type { ResolvedAction, TeachStep } from '@/ai/buiAction'

function isTeachStep(step: unknown): step is TeachStep {
  return (
    typeof step === 'object' &&
    step !== null &&
    typeof (step as Record<string, unknown>).target === 'string' &&
    typeof (step as Record<string, unknown>).explanation === 'string'
  )
}

export function parseBuiAction(parsed: unknown): ResolvedAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const { type, target, value, query, text, plan, steps, closing } = parsed as Record<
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
  if (type === 'teach' && Array.isArray(steps) && steps.length > 0 && steps.every(isTeachStep)) {
    return {
      action: { type: 'teach', steps, closing: typeof closing === 'string' ? closing : undefined },
      plan: parsedPlan,
    }
  }
  return null
}
