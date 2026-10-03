import type { BackendError } from '@/lib/backendError'
import type { DiscoverPage } from '@/types/api/models.generated'

export type {
  DiscoverHeading,
  DiscoverLink,
  DiscoverStepResult,
  Landmark,
} from './api/models.generated'

export type PageSnapshot = DiscoverPage & { location?: string[] }

export type DiscoveryStatus =
  'exploring' | 'found' | 'ambiguous' | 'not-found' | 'failed' | 'cancelled'

type DiscoveryChoice = { label: string; probability: number }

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
