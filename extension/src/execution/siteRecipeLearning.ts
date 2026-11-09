import { afterUse, updateSiteRecipes, withRecipe } from '@/session/siteRecipes'
import type { StoredRecipe } from '@/session/siteRecipes'
import { traceJev } from '@/services/trace/traceClient'

import type { JevLoopEnding, JevLoopOutcome } from './jevTypes'

const WORKED = new Set<JevLoopEnding>(['done', 'goal-reached'])
const FAILED = new Set<JevLoopEnding>([
  'not-actionable',
  'stuck',
  'repeated-stuck',
  'no-action',
  'capped',
  'no-target',
  'unverified',
  'no-field',
  'value-lost',
])

export function learnedRecipes(
  list: StoredRecipe[],
  outcome: JevLoopOutcome,
  now: number,
): StoredRecipe[] {
  const worked = WORKED.has(outcome.ending)
  if (!worked && !FAILED.has(outcome.ending)) return list
  let next = outcome.recipeUsed ? afterUse(list, outcome.recipeUsed, worked) : list
  const recipe = outcome.finalDecision?.recipe
  if (worked && recipe && outcome.steps.length > 0) next = withRecipe(next, recipe, now)
  return next
}

export async function learnFromTask(
  host: string,
  taskId: string,
  outcome: JevLoopOutcome,
): Promise<void> {
  const recipe = outcome.finalDecision?.recipe
  if (!recipe && !outcome.recipeUsed) return
  await updateSiteRecipes(host, (list) => learnedRecipes(list, outcome, Date.now()))
  const learned = recipe && WORKED.has(outcome.ending) && outcome.steps.length > 0
  traceJev(
    taskId,
    'recipe',
    [
      learned ? `Saved for ${host}: ${recipe.task}: ${recipe.steps.join(' → ')}` : '',
      outcome.recipeUsed ? `Followed "${outcome.recipeUsed}", ending ${outcome.ending}` : '',
    ]
      .filter(Boolean)
      .join('. '),
  )
}
