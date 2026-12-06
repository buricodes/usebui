import type { ActTask } from './actTask'
import { keepAwake } from './keepAwake'

const tasks = new Map<string, ActTask>()

export function addTask(task: ActTask): void {
  tasks.set(task.id, task)
  keepAwake('tasks', true)
}

export function removeTask(task: ActTask): boolean {
  const removed = tasks.delete(task.id)
  keepAwake('tasks', tasks.size > 0)
  return removed
}

export function isLive(task: ActTask): boolean {
  return tasks.get(task.id) === task
}

export function taskById(id: string): ActTask | undefined {
  return tasks.get(id)
}

export function taskOnTab(tabId: number): ActTask | undefined {
  return [...tasks.values()].find((task) => task.tabId === tabId)
}

export function foregroundTask(): ActTask | undefined {
  return [...tasks.values()][0]
}

export function ownsTab(task: ActTask): boolean {
  const other = taskOnTab(task.tabId)
  return !other || other === task
}
