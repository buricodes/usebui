import type { TaskCard } from '@/execution/fast/taskCards'

import type { PanelView } from '../panelRun'
import { shortGoal } from './panelTitle'
import { reportParts, withGallery } from './reportParts'

export function errandPanel(card: TaskCard): PanelView | null {
  if (!card.summary) return null
  return {
    id: `errand-${card.taskId}`,
    goal: shortGoal(card.goal),
    parts: withGallery(reportParts(card.summary), card.images),
    citations: {},
    web: [],
    read: [],
    status: 'ready',
    source: { title: card.page?.title ?? '', host: card.page?.host ?? '' },
  }
}
