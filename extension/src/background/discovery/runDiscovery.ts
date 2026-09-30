import { pageName } from '@/discovery/pageName'
import { isCrawlable, normalizeUrl, urlTemplate } from '@/discovery/urls'
import type {
  DiscoveryCandidate,
  DiscoveryLandmark,
  DiscoveryStatus,
  DiscoveryUpdate,
  DiscoveryVerdict,
  PageSnapshot,
} from '@/types/discovery'

import type { BackendError } from '@/lib/backendError'

import { requestVerdict } from './requestVerdict'

const FOUND_THRESHOLD = 0.85
const STRONG_THRESHOLD = 0.7
const CLEAR_LEAD = 0.25
const PAGES_AFTER_STRONG = 3
const AMBIGUOUS_THRESHOLD = 0.6
const SECTION_THRESHOLD = 0.8
const ALTERNATIVE_THRESHOLD = 0.2
const RECORD_PAGE_THRESHOLD = 0.7
const JEV_BUDGET_MS = 10_000
const MIN_FRONTIER_SCORE = 0.02
const UNRATED_PROBABILITY = 0.004
const DEPTH_DECAY = 0.85
const FAN_OUT_MARGIN = 0.15
const CHOICES_SHOWN = 5
const LANDMARK_BOOST: Record<DiscoveryLandmark, number> = {
  sidebar: 1.1,
  'top nav': 1.1,
  body: 1,
  footer: 0.8,
}

type FrontierEntry = {
  url: string
  label: string
  landmark: DiscoveryLandmark
  path?: string
  depth: number
  score: number
  trail: string[]
  recordAt?: number
}

export type DiscoveryJob = {
  jobId: string
  goal: string
  synonyms: string[]
  start: PageSnapshot
  emit: (update: DiscoveryUpdate) => void
  acquire: (url: string, signal: AbortSignal) => Promise<PageSnapshot | null>
  limits: DiscoveryLimits
  signal: AbortSignal
}

export type DiscoveryLimits = { maxWorkers: number; wallClockMs: number }

function contentKey(page: PageSnapshot): string {
  let hash = 2166136261
  const source = `${page.title}\n${page.text.slice(0, 4000)}`
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function extendTrail(trail: string[], path: string | undefined, label: string): string[] {
  const next = [...trail]
  for (const segment of [...(path ? path.split(' > ') : []), label]) {
    if (next[next.length - 1] !== segment) next.push(segment)
  }
  return next
}

function pageTitle(page: PageSnapshot, start: PageSnapshot, trail: string[]): string {
  if (page === start || page.title !== start.title) return page.title
  const heading = page.headings.find((candidate) => candidate.level <= 2)?.text
  return heading ?? trail.at(-1) ?? page.title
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

export function initialUpdate(
  jobId: string,
  goal: string,
  currentTitle: string,
  linksDetected: number,
): DiscoveryUpdate {
  return {
    jobId,
    goal,
    status: 'exploring',
    step: 0,
    pagesVisited: 0,
    linksDetected,
    currentTitle,
    trail: [],
    lastLatencyMs: 0,
    totalCostUsd: 0,
    isTarget: 0,
    noneProbability: 0,
    choices: [],
    alternatives: [],
    elapsedMs: 0,
  }
}

export async function runDiscovery({
  jobId,
  goal,
  synonyms,
  start,
  emit,
  acquire,
  limits,
  signal,
}: DiscoveryJob) {
  const origin = new URL(start.url).origin
  const startedAt = Date.now()
  const visited = new Set<string>()
  const seenContent = new Set<string>()
  const frontier = new Map<string, FrontierEntry>()
  const visits: DiscoveryCandidate[] = []
  let attempted = 0
  let step = 0
  let totalCostUsd = 0
  let totalJevMs = 0
  let found = false
  let attemptedAtStrong: number | null = null
  let displayed: { score: number; trail: string[] } | null = null
  const templateOwners = new Map<string, string>()
  const exploredTemplates = new Set<string>()
  const foundController = new AbortController()
  let fatalError: BackendError | null = null
  const deadline = AbortSignal.timeout(limits.wallClockMs)
  const workSignal = AbortSignal.any([signal, foundController.signal, deadline])

  const startUrl = normalizeUrl(start.url)
  if (startUrl) visited.add(startUrl)
  seenContent.add(contentKey(start))

  let live = initialUpdate(jobId, goal, start.title, start.links.length)

  function publish(patch: Partial<DiscoveryUpdate>) {
    live = { ...live, ...patch, elapsedMs: Date.now() - startedAt }
    emit(live)
  }

  function expandFrontier(
    page: PageSnapshot,
    verdict: DiscoveryVerdict,
    depth: number,
    parentScore: number,
    trail: string[],
    recordAt: number | undefined,
  ) {
    const branchWeight = depth === 0 ? 1 : 1 - verdict.deadEnd * verdict.noneProbability
    for (const link of page.links) {
      if (visited.has(link.href) || !isCrawlable(link.href, origin)) continue
      const probability = Math.max(verdict.linkProbabilities[link.id] ?? 0, UNRATED_PROBABILITY)
      const score =
        DEPTH_DECAY *
        LANDMARK_BOOST[link.landmark] *
        Math.sqrt(parentScore * probability) *
        branchWeight
      const existing = frontier.get(link.href)
      if (existing && existing.score >= score) continue
      const template = urlTemplate(link.href)
      if (template) {
        if (exploredTemplates.has(template)) continue
        const ownerUrl = templateOwners.get(template)
        const owner = ownerUrl ? frontier.get(ownerUrl) : undefined
        if (owner && owner.url !== link.href && owner.score >= score) continue
        if (owner && owner.url !== link.href) frontier.delete(owner.url)
        templateOwners.set(template, link.href)
      }
      frontier.set(link.href, {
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

  async function judge(
    page: PageSnapshot,
    depth: number,
    parentScore: number,
    trail: string[],
    inheritedRecordAt?: number,
  ) {
    const verdictResult = await requestVerdict(goal, synonyms, page, workSignal)
    if (signal.aborted) return
    if (!verdictResult.ok) {
      if (!verdictResult.error.retryable && !fatalError) {
        fatalError = verdictResult.error
        foundController.abort()
      }
      return
    }
    const verdict = verdictResult.data

    step += 1
    totalCostUsd += verdict.costUsd
    totalJevMs += verdict.latencyMs
    const recordAt =
      inheritedRecordAt ??
      (depth > 0 && verdict.isRecordPage >= RECORD_PAGE_THRESHOLD ? trail.length - 1 : undefined)

    const title = pageTitle(page, start, trail)
    const section =
      verdict.section && verdict.sectionProbability >= SECTION_THRESHOLD
        ? page.headings.find((heading) => heading.id === verdict.section)
        : undefined
    visits.push({
      url: section ? `${page.url.split('#')[0]}#${section.id}` : page.url,
      title: section ? `${title} › ${section.text}` : title,
      confidence: verdict.isTarget,
      trail,
      recordAt,
    })

    const choices = page.links
      .map((link) => ({ label: link.label, probability: verdict.linkProbabilities[link.id] ?? 0 }))
      .sort((a, b) => b.probability - a.probability)
      .slice(0, CHOICES_SHOWN)

    const onDisplayedBranch =
      displayed !== null && displayed.trail.every((segment, index) => trail[index] === segment)
    const leads = depth === 0 || !displayed || parentScore >= displayed.score || onDisplayedBranch
    if (depth > 0 && leads) displayed = { score: parentScore, trail }
    if (leads) {
      publish({
        step,
        pagesVisited: attempted,
        linksDetected: page.links.length,
        currentTitle: title,
        trail,
        lastLatencyMs: verdict.latencyMs,
        totalCostUsd,
        isTarget: verdict.isTarget,
        noneProbability: verdict.noneProbability,
        choices,
      })
    } else {
      publish({ step, pagesVisited: attempted, lastLatencyMs: verdict.latencyMs, totalCostUsd })
    }

    if (verdict.isTarget >= STRONG_THRESHOLD && attemptedAtStrong === null) {
      attemptedAtStrong = attempted
    }
    if (verdict.isTarget >= FOUND_THRESHOLD) {
      found = true
      foundController.abort()
      return
    }
    expandFrontier(page, verdict, depth, parentScore, trail, recordAt)
  }

  async function explore(entry: FrontierEntry) {
    const page = await acquire(entry.url, workSignal)
    if (!page || workSignal.aborted) return
    const landedUrl = normalizeUrl(page.url)
    if (landedUrl && landedUrl !== entry.url) {
      if (visited.has(landedUrl)) return
      visited.add(landedUrl)
    }
    const key = contentKey(page)
    if (seenContent.has(key)) return
    seenContent.add(key)
    await judge(
      page,
      entry.depth,
      entry.score,
      extendTrail(entry.trail, entry.path, entry.label),
      entry.recordAt,
    )
  }

  function takeNext(runningScores: number[]): FrontierEntry | null {
    if (runningScores.length >= limits.maxWorkers) return null
    let top: FrontierEntry | undefined
    for (const entry of frontier.values()) {
      if (!top || entry.score > top.score) top = entry
    }
    if (!top || top.score < MIN_FRONTIER_SCORE) return null
    if (runningScores.length > 0 && Math.max(...runningScores) - top.score > FAN_OUT_MARGIN) {
      return null
    }
    frontier.delete(top.url)
    visited.add(top.url)
    const template = urlTemplate(top.url)
    if (template) exploredTemplates.add(template)
    attempted += 1
    return top
  }

  function canLaunch(): boolean {
    if (found || workSignal.aborted || totalJevMs >= JEV_BUDGET_MS) return false
    return attemptedAtStrong === null || attempted - attemptedAtStrong < PAGES_AFTER_STRONG
  }

  function finish() {
    if (signal.aborted) {
      publish({ status: 'cancelled' })
      return
    }
    if (fatalError) {
      publish({ status: 'failed', alternatives: [], pagesVisited: attempted, error: fatalError })
      return
    }
    const ranked = bestPerDestination(visits)
    const [best, second] = ranked
    let status: DiscoveryStatus
    let result: DiscoveryCandidate | undefined
    let alternatives: DiscoveryCandidate[]

    if (!best) {
      status = 'failed'
      alternatives = []
    } else if (
      found ||
      best.confidence >= FOUND_THRESHOLD ||
      (best.confidence >= STRONG_THRESHOLD &&
        (!second || best.confidence - second.confidence >= CLEAR_LEAD))
    ) {
      status = 'found'
      result = best
      alternatives = ranked.slice(1, 3).filter((v) => v.confidence >= ALTERNATIVE_THRESHOLD)
    } else if (second && second.confidence >= AMBIGUOUS_THRESHOLD) {
      status = 'ambiguous'
      result = best
      alternatives = [second]
    } else {
      status = 'not-found'
      alternatives = ranked.slice(0, 3).filter((v) => v.confidence >= ALTERNATIVE_THRESHOLD)
    }

    publish({
      status,
      result,
      alternatives,
      pagesVisited: attempted,
      trail: result?.trail ?? live.trail,
    })
  }

  publish({})
  await judge(start, 0, 1, [pageName(start)])

  const running = new Map<Promise<void>, number>()
  const launch = () => {
    while (canLaunch()) {
      const entry = takeNext(Array.from(running.values()))
      if (!entry) return
      const task: Promise<void> = explore(entry)
        .catch(() => undefined)
        .finally(() => running.delete(task))
      running.set(task, entry.score)
      publish({ pagesVisited: attempted })
    }
  }
  launch()
  while (running.size > 0) {
    await Promise.race(running.keys())
    launch()
  }

  finish()
}
