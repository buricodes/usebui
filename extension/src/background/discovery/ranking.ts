import { normalizeUrl } from '@/discovery/urls'
import type { DiscoveryCandidate, DiscoveryStatus } from '@/types/discovery'

export const FOUND_THRESHOLD = 0.85
export const STRONG_THRESHOLD = 0.7
const CLEAR_LEAD = 0.25
const AMBIGUOUS_THRESHOLD = 0.6
const ALTERNATIVE_THRESHOLD = 0.2

export type DiscoveryOutcome = {
  status: DiscoveryStatus
  result?: DiscoveryCandidate
  alternatives: DiscoveryCandidate[]
}

function bestPerDestination(candidates: DiscoveryCandidate[]): DiscoveryCandidate[] {
  const best = new Map<string, DiscoveryCandidate>()
  for (const candidate of candidates) {
    const key = `${normalizeUrl(candidate.url) ?? candidate.url}\n${candidate.title}`
    const existing = best.get(key)
    if (!existing || candidate.confidence > existing.confidence) best.set(key, candidate)
  }
  return Array.from(best.values()).sort((a, b) => b.confidence - a.confidence)
}

function strongEnough(found: boolean, best: DiscoveryCandidate, second?: DiscoveryCandidate) {
  return (
    found ||
    best.confidence >= FOUND_THRESHOLD ||
    (best.confidence >= STRONG_THRESHOLD &&
      (!second || best.confidence - second.confidence >= CLEAR_LEAD))
  )
}

export function rankOutcome(visits: DiscoveryCandidate[], found: boolean): DiscoveryOutcome {
  const ranked = bestPerDestination(visits)
  const [best, second] = ranked
  const alternativesFrom = (list: DiscoveryCandidate[]) =>
    list.filter((v) => v.confidence >= ALTERNATIVE_THRESHOLD)

  if (!best) return { status: 'failed', alternatives: [] }
  if (strongEnough(found, best, second)) {
    return { status: 'found', result: best, alternatives: alternativesFrom(ranked.slice(1, 3)) }
  }
  if (second && second.confidence >= AMBIGUOUS_THRESHOLD) {
    return { status: 'ambiguous', result: best, alternatives: [second] }
  }
  return { status: 'not-found', alternatives: alternativesFrom(ranked.slice(0, 3)) }
}
