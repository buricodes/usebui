import type { ObservationEvent } from '@/observation'

export type NarratedMessage = {
  speech?: string
}

export function describeStuck(events: ObservationEvent[]): string {
  if (events.some((event) => event.type === 'TargetNotFound')) {
    return "I couldn't find that on the page at all — could you point me at it more specifically?"
  }
  return 'I tried that and nothing happened — could you point me at the exact button or field?'
}
