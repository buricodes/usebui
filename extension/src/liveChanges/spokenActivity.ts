import type { SpokenActivity } from '@/types/api/models.generated'

import type { RecordedTurn } from './journeyRecorder'

const MAX_PAGES = 12
const MAX_CHANGES = 60

export function spokenActivityOf({
  journey,
  pageChanges,
}: RecordedTurn): SpokenActivity | undefined {
  if (journey.length === 0 && pageChanges.length === 0) return undefined
  return {
    journey: journey.length > 0 ? journey.slice(-MAX_PAGES) : undefined,
    pageChanges: pageChanges.length > 0 ? pageChanges.slice(-MAX_CHANGES) : undefined,
  }
}
