import type { ContextNode, PageChange } from '@/types/api/models.generated'

export const BUI_JOURNEY_PAGE_MESSAGE = 'bui/journey-page'
export const BUI_JOURNEY_TAKE_MESSAGE = 'bui/journey-take'

export type RecordedPage = {
  id: string
  title: string
  address: string
  arrivedAt: number
  content?: ContextNode
  changes: PageChange[]
}

export type JourneyPageMessage = { type: typeof BUI_JOURNEY_PAGE_MESSAGE; page: RecordedPage }

export type RecordedJourney = { startedAt: number; pages: RecordedPage[] }
