import { describe, expect, it, vi } from 'vitest'

import type { StoredRecipe } from '@/session/siteRecipes'

import type { JevLoopEnding, JevLoopOutcome } from './jevTypes'

vi.mock('@/services/trace/traceClient', () => ({ traceJev: () => undefined }))

const { learnedRecipes } = await import('./siteRecipeLearning')

const recipe = { task: 'move a work item to another status', steps: ['Change status'] }

function outcome(ending: JevLoopEnding, fields: Partial<JevLoopOutcome> = {}): JevLoopOutcome {
  return {
    ending,
    steps: [{}],
    finalDecision: { action: 'done', recipe },
    ...fields,
  } as unknown as JevLoopOutcome
}

const old: StoredRecipe = { task: 'open settings', steps: ['Profile'], savedAt: 1, failures: 1 }

describe('learnedRecipes', () => {
  it('saves the route of a task that finished after real steps', () => {
    expect(learnedRecipes([], outcome('done'), 9)).toEqual([{ ...recipe, savedAt: 9, failures: 0 }])
    expect(learnedRecipes([], outcome('done', { steps: [] }), 9)).toEqual([])
  })

  it('counts a failure against the route Bui followed, and ignores a stop', () => {
    expect(learnedRecipes([old], outcome('stuck', { recipeUsed: 'open settings' }), 9)).toEqual([])
    expect(learnedRecipes([old], outcome('aborted', { recipeUsed: 'open settings' }), 9)).toEqual([
      old,
    ])
  })

  it('does not blame the route when Bui stopped for consent, a login or the network', () => {
    for (const ending of ['needs-consent', 'blocked', 'request-failed', 'demo-stopped'] as const) {
      expect(learnedRecipes([old], outcome(ending, { recipeUsed: 'open settings' }), 9)).toEqual([
        old,
      ])
    }
  })
})
