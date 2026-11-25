import { afterEach, describe, expect, it } from 'vitest'

import type { ActTask } from './actTask'
import { addTask, foregroundTask, helperCount, ownsTab, removeTask, taskOnTab } from './registry'

const made: ActTask[] = []

function task(id: string, tabId: number, background: boolean): ActTask {
  const created = { id, tabId, background } as ActTask
  made.push(created)
  addTask(created)
  return created
}

afterEach(() => made.splice(0).forEach(removeTask))

describe('task registry', () => {
  it('finds the foreground task on a tab before a helper there', () => {
    const helper = task('h', 5, true)
    const main = task('m', 5, false)
    expect(taskOnTab(5)).toBe(main)
    expect(ownsTab(helper)).toBe(false)
    expect(foregroundTask()).toBe(main)
    expect(helperCount()).toBe(1)
  })

  it('follows a task when it moves to another tab', () => {
    const main = task('m', 1, false)
    main.tabId = 2
    expect(taskOnTab(1)).toBeUndefined()
    expect(taskOnTab(2)).toBe(main)
  })
})
