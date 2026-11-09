import { describe, expect, it } from 'vitest'

import { afterUse, recipesToSend, withRecipe } from './siteRecipes'
import type { StoredRecipe } from './siteRecipes'

const move = {
  task: 'move a work item to another status',
  steps: ['More actions', 'Change status'],
}

function stored(task: string, failures = 0): StoredRecipe {
  return { task, steps: ['a'], savedAt: 1, failures }
}

describe('site recipes', () => {
  it('puts a new route first and replaces an older one for the same task', () => {
    const list = withRecipe(
      [stored('Move a work item to another status'), stored('open settings')],
      move,
      5,
    )
    expect(list.map((recipe) => recipe.task)).toEqual([move.task, 'open settings'])
    expect(list[0]).toMatchObject({ steps: move.steps, savedAt: 5, failures: 0 })
  })

  it('drops a route after it fails twice and forgives it when it works', () => {
    const once = afterUse([stored(move.task)], move.task, false)
    expect(once[0]?.failures).toBe(1)
    expect(afterUse(once, move.task, false)).toEqual([])
    expect(afterUse(once, move.task, true)[0]?.failures).toBe(0)
  })

  it('sends at most five routes, without the bookkeeping', () => {
    const list = Array.from({ length: 7 }, (_, i) => stored(`task ${i}`))
    expect(recipesToSend(list)).toHaveLength(5)
    expect(recipesToSend(list)[0]).toEqual({ task: 'task 0', steps: ['a'] })
  })
})
