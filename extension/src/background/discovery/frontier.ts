import { isCrawlable, urlTemplate } from '@/discovery/urls'
import type { DiscoverStepResult, Landmark, PageSnapshot } from '@/types/discovery'

const MIN_FRONTIER_SCORE = 0.02
const UNRATED_PROBABILITY = 0.004
const DEPTH_DECAY = 0.85
const FAN_OUT_MARGIN = 0.15
const LANDMARK_BOOST: Record<Landmark, number> = {
  sidebar: 1.1,
  'top nav': 1.1,
  body: 1,
  footer: 0.8,
}

export type FrontierEntry = {
  url: string
  label: string
  landmark: Landmark
  path?: string
  depth: number
  score: number
  trail: string[]
  recordAt?: number
}

export class Frontier {
  attempted = 0
  private readonly entries = new Map<string, FrontierEntry>()
  private readonly visited = new Set<string>()
  private readonly templateOwners = new Map<string, string>()
  private readonly exploredTemplates = new Set<string>()

  constructor(private readonly origin: string) {}

  hasVisited(url: string): boolean {
    return this.visited.has(url)
  }

  markVisited(url: string) {
    this.visited.add(url)
  }

  expand(
    page: PageSnapshot,
    verdict: DiscoverStepResult,
    depth: number,
    parentScore: number,
    trail: string[],
    recordAt: number | undefined,
  ) {
    const branchWeight = depth === 0 ? 1 : 1 - verdict.deadEnd * verdict.noneProbability
    for (const link of page.links) {
      if (this.visited.has(link.href) || !isCrawlable(link.href, this.origin)) continue
      const probability = Math.max(verdict.linkProbabilities[link.id] ?? 0, UNRATED_PROBABILITY)
      const score =
        DEPTH_DECAY *
        LANDMARK_BOOST[link.landmark] *
        Math.sqrt(parentScore * probability) *
        branchWeight
      const existing = this.entries.get(link.href)
      if (existing && existing.score >= score) continue
      if (!this.claimTemplate(link.href, score)) continue
      this.entries.set(link.href, {
        url: link.href,
        label: link.label,
        landmark: link.landmark,
        path: link.path,
        depth: depth + 1,
        score,
        trail,
        recordAt,
      })
    }
  }

  private claimTemplate(url: string, score: number): boolean {
    const template = urlTemplate(url)
    if (!template) return true
    if (this.exploredTemplates.has(template)) return false
    const ownerUrl = this.templateOwners.get(template)
    const owner = ownerUrl ? this.entries.get(ownerUrl) : undefined
    if (owner && owner.url !== url && owner.score >= score) return false
    if (owner && owner.url !== url) this.entries.delete(owner.url)
    this.templateOwners.set(template, url)
    return true
  }

  takeNext(runningScores: number[], maxWorkers: number): FrontierEntry | null {
    if (runningScores.length >= maxWorkers) return null
    let top: FrontierEntry | undefined
    for (const entry of this.entries.values()) {
      if (!top || entry.score > top.score) top = entry
    }
    if (!top || top.score < MIN_FRONTIER_SCORE) return null
    if (runningScores.length > 0 && Math.max(...runningScores) - top.score > FAN_OUT_MARGIN) {
      return null
    }
    this.entries.delete(top.url)
    this.visited.add(top.url)
    const template = urlTemplate(top.url)
    if (template) this.exploredTemplates.add(template)
    this.attempted += 1
    return top
  }
}
