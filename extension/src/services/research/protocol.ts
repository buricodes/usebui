import type { ResearchedPage } from '@/types/api/models.generated'

export type { ResearchedPage }

export const BUI_RESEARCH_MESSAGE = 'bui/research'

export type ResearchRequest = { type: typeof BUI_RESEARCH_MESSAGE; urls: string[] }
