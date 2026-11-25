import { afterEach, describe, expect, it } from 'vitest'

import type { ActTask } from './actTask'
import { addTask, foregroundTask, ownsTab, removeTask, taskOnTab } from './registry'

const made: ActTask[] = []

function task(id: string, tabId: number): ActTask {
  const created = { id, tabId } as ActTask
  made.push(created)
  addTask(created)
  return created
}

afterEach(() => made.splice(0).forEach(removeTask))

describe('task registry', () => {
  it('finds the task on a tab and knows it owns that tab', () => {
    const main = task('m', 5)
    expect(taskOnTab(5)).toBe(main)
    expect(ownsTab(main)).toBe(true)
    expect(foregroundTask()).toBe(main)
  })

  it('follows a task when it moves to another tab', () => {
    const main = task('m', 1)
    main.tabId = 2
    expect(taskOnTab(1)).toBeUndefined()
    expect(taskOnTab(2)).toBe(main)
  })
})
