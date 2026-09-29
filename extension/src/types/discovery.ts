import type { BackendError } from '@/lib/backendError'

export type DiscoveryLandmark = 'sidebar' | 'top nav' | 'body' | 'footer'

export type PageLink = {
  id: string
  label: string
  href: string
  landmark: DiscoveryLandmark
  path?: string
  description?: string
}

export type PageHeading = { id: string; text: string; level: number }

export type PageSnapshot = {
  url: string
  title: string
  headings: PageHeading[]
  text: string
  links: PageLink[]
  location?: string[]
}

export type DiscoveryVerdict = {
  isTarget: number
  deadEnd: number
  isRecordPage: number
  section?: string
  sectionProbability: number
  linkProbabilities: Record<string, number>
  noneProbability: number
  latencyMs: number
  costUsd: number
  inputTokens: number
}

export type DiscoveryStatus =
  'exploring' | 'found' | 'ambiguous' | 'not-found' | 'failed' | 'cancelled'

export type DiscoveryChoice = { label: string; probability: number }

export type DiscoveryCandidate = {
  url: string
  title: string
  confidence: number
  trail: string[]
  recordAt?: number
}

export type DiscoveryUpdate = {
  jobId: string
  goal: string
  status: DiscoveryStatus
  step: number
  pagesVisited: number
  linksDetected: number
  currentTitle: string
  trail: string[]
  lastLatencyMs: number
  totalCostUsd: number
  isTarget: number
  noneProbability: number
  choices: DiscoveryChoice[]
  result?: DiscoveryCandidate
  alternatives: DiscoveryCandidate[]
  elapsedMs: number
  error?: BackendError
}
