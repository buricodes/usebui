import { pageName } from '@/discovery/pageName'
import { normalizeUrl } from '@/discovery/urls'
import type { DiscoveryCandidate, DiscoveryUpdate, PageSnapshot } from '@/types/discovery'

import type { BackendError } from '@/lib/backendError'

import { Frontier } from './frontier'
import type { FrontierEntry } from './frontier'
import { FOUND_THRESHOLD, rankOutcome, STRONG_THRESHOLD } from './ranking'
import { requestVerdict } from './requestVerdict'

const PAGES_AFTER_STRONG = 3
const SECTION_THRESHOLD = 0.8
const RECORD_PAGE_THRESHOLD = 0.7
const JEV_BUDGET_MS = 10_000
const CHOICES_SHOWN = 5
type DiscoveryJob = {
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
  const frontier = new Frontier(origin)
  const seenContent = new Set<string>()
  const visits: DiscoveryCandidate[] = []
  let step = 0
  let totalCostUsd = 0
  let totalJevMs = 0
  let found = false
  let attemptedAtStrong: number | null = null
  let displayed: { score: number; trail: string[] } | null = null
  const foundController = new AbortController()
  let fatalError: BackendError | null = null
  const deadline = AbortSignal.timeout(limits.wallClockMs)
  const workSignal = AbortSignal.any([signal, foundController.signal, deadline])

  const startUrl = normalizeUrl(start.url)
  if (startUrl) frontier.markVisited(startUrl)
  seenContent.add(contentKey(start))

  let live = initialUpdate(jobId, goal, start.title, start.links.length)

  function publish(patch: Partial<DiscoveryUpdate>) {
    live = { ...live, ...patch, elapsedMs: Date.now() - startedAt }
    emit(live)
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
        pagesVisited: frontier.attempted,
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
      publish({
        step,
        pagesVisited: frontier.attempted,
        lastLatencyMs: verdict.latencyMs,
        totalCostUsd,
      })
    }

    if (verdict.isTarget >= STRONG_THRESHOLD && attemptedAtStrong === null) {
      attemptedAtStrong = frontier.attempted
    }
    if (verdict.isTarget >= FOUND_THRESHOLD) {
      found = true
      foundController.abort()
      return
    }
    frontier.expand(page, verdict, depth, parentScore, trail, recordAt)
  }

  async function explore(entry: FrontierEntry) {
    const page = await acquire(entry.url, workSignal)
    if (!page || workSignal.aborted) return
    const landedUrl = normalizeUrl(page.url)
    if (landedUrl && landedUrl !== entry.url) {
      if (frontier.hasVisited(landedUrl)) return
      frontier.markVisited(landedUrl)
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

  function canLaunch(): boolean {
    if (found || workSignal.aborted || totalJevMs >= JEV_BUDGET_MS) return false
    return attemptedAtStrong === null || frontier.attempted - attemptedAtStrong < PAGES_AFTER_STRONG
  }

  function finish() {
    if (signal.aborted) {
      publish({ status: 'cancelled' })
      return
    }
    if (fatalError) {
      publish({
        status: 'failed',
        alternatives: [],
        pagesVisited: frontier.attempted,
        error: fatalError,
      })
      return
    }
    const { status, result, alternatives } = rankOutcome(visits, found)

    publish({
      status,
      result,
      alternatives,
      pagesVisited: frontier.attempted,
      trail: result?.trail ?? live.trail,
    })
  }

  publish({})
  await judge(start, 0, 1, [pageName(start)])

  const running = new Map<Promise<void>, number>()
  const launch = () => {
    while (canLaunch()) {
      const entry = frontier.takeNext(Array.from(running.values()), limits.maxWorkers)
      if (!entry) return
      const task: Promise<void> = explore(entry)
        .catch(() => undefined)
        .finally(() => running.delete(task))
      running.set(task, entry.score)
      publish({ pagesVisited: frontier.attempted })
    }
  }
  launch()
  while (running.size > 0) {
    await Promise.race(running.keys())
    launch()
  }

  finish()
}
