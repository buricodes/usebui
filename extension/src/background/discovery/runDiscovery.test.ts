import { describe, expect, it, vi } from 'vitest'

import type { BackendResult } from '@/lib/backendError'
import type { DiscoverStepResult, DiscoveryUpdate, PageSnapshot } from '@/types/discovery'

const verdicts = new Map<string, BackendResult<DiscoverStepResult>>()

vi.mock('./requestVerdict', () => ({
  requestVerdict: async (_goal: string, _synonyms: string[], page: PageSnapshot) =>
    verdicts.get(page.url) ?? { ok: true, data: verdict({}) },
}))

const { runDiscovery } = await import('./runDiscovery')

const ORIGIN = 'https://app.example.com'

type Link = {
  id: string
  path: string
  label: string
  landmark?: 'sidebar' | 'top nav' | 'body' | 'footer'
}

function page(path: string, title: string, links: Link[] = []): PageSnapshot {
  return {
    url: ORIGIN + path,
    title,
    headings: [],
    text: `${title} page`,
    links: links.map((link) => ({
      id: link.id,
      label: link.label,
      href: ORIGIN + link.path,
      landmark: link.landmark ?? 'sidebar',
    })),
  }
}

function verdict(overrides: Partial<DiscoverStepResult>): DiscoverStepResult {
  return {
    isTarget: 0.05,
    deadEnd: 0,
    isRecordPage: 0,
    sectionProbability: 0,
    linkProbabilities: {},
    noneProbability: 0.1,
    latencyMs: 100,
    costUsd: 0.001,
    inputTokens: 10,
    ...overrides,
  }
}

const site: Record<string, PageSnapshot> = {
  [ORIGIN + '/']: page('/', 'Dashboard', [
    { id: 'a', path: '/billing', label: 'Billing' },
    { id: 'b', path: '/team', label: 'Team', landmark: 'top nav' },
    { id: 'c', path: '/blog', label: 'Blog', landmark: 'footer' },
  ]),
  [ORIGIN + '/billing']: page('/billing', 'Billing', [
    { id: 'd', path: '/billing/invoices', label: 'Invoices', landmark: 'body' },
  ]),
  [ORIGIN + '/billing/invoices']: page('/billing/invoices', 'Invoices'),
  [ORIGIN + '/team']: page('/team', 'Team'),
  [ORIGIN + '/blog']: page('/blog', 'Blog'),
}

function strip(update: DiscoveryUpdate) {
  return { ...update, elapsedMs: 0 }
}

async function discover(
  script: Record<string, BackendResult<DiscoverStepResult>>,
  signal = new AbortController().signal,
) {
  verdicts.clear()
  for (const [path, result] of Object.entries(script)) verdicts.set(ORIGIN + path, result)
  const updates: DiscoveryUpdate[] = []
  await runDiscovery({
    jobId: 'job',
    goal: 'find invoices',
    synonyms: [],
    start: site[ORIGIN + '/']!,
    emit: (update) => updates.push(update),
    acquire: async (url) => site[url] ?? null,
    limits: { maxWorkers: 3, wallClockMs: 60_000 },
    signal,
  })
  const last = updates.at(-1)!
  return {
    final: strip(last),
    trailOfTitles: updates.map(
      (update) => `${update.status} ${update.step} ${update.currentTitle}`,
    ),
  }
}

const ok = (data: DiscoverStepResult): BackendResult<DiscoverStepResult> => ({ ok: true, data })

describe('runDiscovery', () => {
  it('follows the strongest links to the target', async () => {
    expect(
      await discover({
        '/': ok(verdict({ linkProbabilities: { a: 0.7, b: 0.2, c: 0.01 } })),
        '/billing': ok(verdict({ isTarget: 0.5, linkProbabilities: { d: 0.9 } })),
        '/billing/invoices': ok(verdict({ isTarget: 0.92 })),
      }),
    ).toMatchSnapshot()
  })

  it('reports two close candidates as ambiguous', async () => {
    expect(
      await discover({
        '/': ok(verdict({ linkProbabilities: { a: 0.5, b: 0.5 } })),
        '/billing': ok(verdict({ isTarget: 0.66 })),
        '/team': ok(verdict({ isTarget: 0.64 })),
      }),
    ).toMatchSnapshot()
  })

  it('reports not found when nothing scores well', async () => {
    expect(
      await discover({
        '/': ok(verdict({ linkProbabilities: { a: 0.3, b: 0.3, c: 0.3 } })),
      }),
    ).toMatchSnapshot()
  })

  it('stops and fails on an error that will not go away', async () => {
    expect(
      await discover({
        '/': {
          ok: false,
          error: { reason: 'out_of_credits', message: 'no credits', retryable: false },
        },
      }),
    ).toMatchSnapshot()
  })

  it('reports cancelled when the job is stopped', async () => {
    const controller = new AbortController()
    controller.abort()
    expect(await discover({}, controller.signal)).toMatchSnapshot()
  })
})
