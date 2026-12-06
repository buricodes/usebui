import { trySend } from '@/messaging'

import { BUI_RESEARCH_MESSAGE } from './protocol'
import type { ResearchedPage } from './protocol'

export async function readPagesInBackground(urls: string[]): Promise<ResearchedPage[]> {
  return (await trySend({ type: BUI_RESEARCH_MESSAGE, urls })) ?? []
}
