import type { DiscoveryCandidate, DiscoveryUpdate } from '@/types/discovery'

function pageWithAddress(candidate: DiscoveryCandidate): string {
  return `"${candidate.title}" (${candidate.url})`
}

function route(candidate: DiscoveryCandidate): string {
  return candidate.trail.length > 1 ? `, reached via ${candidate.trail.join(' > ')}` : ''
}

export function describeDiscoveryForMemory(update: DiscoveryUpdate): string | null {
  const { result, alternatives } = update
  const [other] = alternatives
  if (update.status === 'found' && result) {
    return `[Deep Discovery found ${pageWithAddress(result)}${route(result)}. The user is not there yet.]`
  }
  if (update.status === 'ambiguous' && result && other) {
    return `[Deep Discovery found two likely pages: ${pageWithAddress(result)} and ${pageWithAddress(other)}. The user is not on either yet.]`
  }
  if (update.status === 'not-found') {
    const closest = other
      ? ` The closest page offered was ${pageWithAddress(other)}${route(other)}. The user is not there yet.`
      : ''
    return `[Deep Discovery searched ${update.pagesVisited} pages without finding it.${closest}]`
  }
  return null
}
