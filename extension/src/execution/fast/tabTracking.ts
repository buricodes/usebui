import type { ActTab } from '@/types/api/models.generated'

export const MAX_TABS = 40
const HELPER_LIMIT = 3

export type TabTrail = { current: number; previous: number[] }

type TabInfo = { id?: number; title?: string; url?: string; active?: boolean }

export function followTab(trail: TabTrail, id: number): TabTrail {
  if (id === trail.current) return trail
  return { current: id, previous: [...trail.previous.filter((tab) => tab !== id), trail.current] }
}

export function afterClose(trail: TabTrail, closed: number, open: number[]): TabTrail | null {
  const previous = trail.previous.filter((tab) => tab !== closed && open.includes(tab))
  if (closed !== trail.current) return { ...trail, previous }
  const back = previous.at(-1)
  return back === undefined ? null : { current: back, previous: previous.slice(0, -1) }
}

export function canClose(tabsInWindow: number): boolean {
  return tabsInWindow > 1
}

export function listTabs(tabs: TabInfo[], current: number): ActTab[] {
  const known = tabs.filter((tab): tab is TabInfo & { id: number } => tab.id !== undefined)
  const kept = known.slice(0, MAX_TABS)
  const task = known.find((tab) => tab.id === current)
  if (task && !kept.includes(task)) kept[kept.length - 1] = task
  return kept.map((tab) => ({
    id: tab.id,
    title: tab.title ?? '',
    url: tab.url ?? '',
    ...(tab.active ? { active: true } : {}),
  }))
}

export function canStartHelper(running: number): boolean {
  return running < HELPER_LIMIT
}
