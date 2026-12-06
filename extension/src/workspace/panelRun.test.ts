import { describe, expect, it, vi } from 'vitest'

import { makeBackendError } from '@/lib/backendError'
import type { PanelEvent } from '@/services/panel'
import type { PageRead } from '@/types/api/models.generated'

import { newPanelView, runPanel } from './panelRun'
import type { PanelView } from './panelRun'

const page: PageRead = {
  url: 'https://www.shop.test/list',
  title: 'Shop',
  sections: [{ text: 'hi' }],
  tables: [],
  images: [],
}
const request = { goal: 'keep it', page, recentTurns: [] }

function harness() {
  const seen: PanelView[] = []
  const ready: PanelView[] = []
  const errors: string[] = []
  const deps = {
    update: (view: PanelView) => seen.push(view),
    onReady: (view: PanelView) => ready.push(view),
    showError: (error: { reason: string }) => errors.push(error.reason),
  }
  return { seen, ready, errors, deps, last: () => seen[seen.length - 1] }
}

describe('runPanel', () => {
  it('adds parts as they stream, marks the panel ready and reports it once', () => {
    const h = harness()
    runPanel(
      newPanelView('p1', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) => {
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Hi' } } })
          onEvent({ event: 'part', data: { index: 1, part: { kind: 'carousel' } } })
          onEvent({ event: 'done', data: { parts: 1, dropped: 0 } })
        },
      },
      new AbortController().signal,
    )
    expect(h.last()?.parts).toEqual([{ kind: 'heading', text: 'Hi' }])
    expect(h.last()?.status).toBe('ready')
    expect(h.ready).toHaveLength(1)
    expect(h.last()?.source.host).toBe('shop.test')
  })

  it('marks the panel failed and shows the error', () => {
    const h = harness()
    runPanel(
      newPanelView('p1', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) =>
          onEvent({ event: 'error', data: makeBackendError('timeout') }),
      },
      new AbortController().signal,
    )
    expect(h.last()?.status).toBe('failed')
    expect(h.errors).toEqual(['timeout'])
    expect(h.ready).toHaveLength(0)
  })
})

describe('runPanel while streaming', () => {
  it('shows the part being written, then settles it in place', () => {
    const h = harness()
    runPanel(
      newPanelView('p2', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) => {
          onEvent({ event: 'start', data: { index: 0, kind: 'paragraph' } })
          h.deps.update({ ...h.last()!, goal: 'after start' })
          onEvent({
            event: 'delta',
            data: {
              index: 0,
              part: { kind: 'paragraph', text: 'Half [s2]' },
              citations: [{ id: 's2', title: 'Guide', url: 'https://g.test', site: 'g.test' }],
            },
          })
          h.deps.update({ ...h.last()!, goal: 'after delta' })
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'paragraph', text: 'Whole' } } })
          onEvent({ event: 'done', data: { parts: 1, dropped: 0 } })
        },
      },
      new AbortController().signal,
    )
    const afterStart = h.seen.find((view) => view.goal === 'after start')
    const afterDelta = h.seen.find((view) => view.goal === 'after delta')
    expect(afterStart?.pending).toEqual({ kind: 'paragraph' })
    expect(afterDelta?.pending?.part).toEqual({ kind: 'paragraph', text: 'Half [s2]' })
    expect(afterDelta?.citations.s2?.title).toBe('Guide')
    expect(h.last()?.pending).toBeUndefined()
    expect(h.last()?.parts).toEqual([{ kind: 'paragraph', text: 'Whole' }])
  })
})

describe('runPanel reaching beyond the page', () => {
  it('shows what Bui is doing on the web until the next part lands', () => {
    const h = harness()
    runPanel(
      newPanelView('p3', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) => {
          onEvent({ event: 'activity', data: { text: 'Searching the web for “grants”' } })
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Grants' } } })
        },
      },
      new AbortController().signal,
    )
    expect(h.seen[0]?.activity).toBe('Searching the web for “grants”')
    expect(h.last()?.activity).toBeUndefined()
  })

  it('keeps every page searched on the web', () => {
    const h = harness()
    const page = { id: 's9', title: 'Grants in Scotland', url: 'https://g.scot', site: 'g.scot' }
    runPanel(
      newPanelView('p4', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) => {
          onEvent({ event: 'web', data: { pages: [page] } })
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Grants' } } })
          onEvent({ event: 'done', data: { parts: 1, dropped: 0 } })
        },
      },
      new AbortController().signal,
    )
    expect(h.last()?.web).toEqual([page])
    expect(h.last()?.citations.s9).toEqual(page)
  })

  it('reads the linked pages it asks for, then writes the panel with them', async () => {
    const h = harness()
    const payloads: unknown[] = []
    const asked = [
      { id: 's4', title: 'Aero 14', url: 'https://shop.test/aero', site: 'shop.test' },
      { id: 's5', title: 'Volt 13', url: 'https://shop.test/volt', site: 'shop.test' },
    ]
    runPanel(
      newPanelView('p5', request),
      request,
      {
        ...h.deps,
        readLinks: async () => [
          { url: 'https://shop.test/aero', title: 'Aero 14', text: 'Two years warranty' },
        ],
        stream: (payload, onEvent) => {
          payloads.push(payload)
          if (payloads.length === 1) {
            onEvent({ event: 'start', data: { index: 0, kind: 'paragraph' } })
            onEvent({ event: 'read', data: { pages: asked } })
            return
          }
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Aero' } } })
          onEvent({ event: 'done', data: { parts: 1, dropped: 0 } })
        },
      },
      new AbortController().signal,
    )
    expect(h.last()?.activity).toBe('Reading 2 linked pages')
    expect(h.last()?.pending).toBeUndefined()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(payloads).toHaveLength(2)
    expect((payloads[1] as { linked: { text: string }[] }).linked.map((page) => page.text)).toEqual(
      ['Two years warranty', 'This page could not be opened.'],
    )
    expect(h.last()?.status).toBe('ready')
  })
})

describe('runPanel when it does not finish', () => {
  it('marks a panel stopped part way as failed and keeps what it wrote', () => {
    const h = harness()
    const controller = new AbortController()
    runPanel(
      newPanelView('p6', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) =>
          onEvent({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Hi' } } }),
      },
      controller.signal,
    )
    controller.abort()
    expect(h.last()?.status).toBe('failed')
    expect(h.last()?.parts).toHaveLength(1)
    expect(h.ready).toHaveLength(0)
  })

  it('treats a finished panel with nothing in it as failed', () => {
    const h = harness()
    runPanel(
      newPanelView('p7', request),
      request,
      {
        ...h.deps,
        stream: (_payload, onEvent) => onEvent({ event: 'done', data: { parts: 0, dropped: 2 } }),
      },
      new AbortController().signal,
    )
    expect(h.last()?.status).toBe('failed')
    expect(h.ready).toHaveLength(0)
  })

  it('gives up on a stream that goes quiet', () => {
    vi.useFakeTimers()
    const h = harness()
    runPanel(
      newPanelView('p8', request),
      request,
      { ...h.deps, stream: () => undefined },
      new AbortController().signal,
    )
    vi.advanceTimersByTime(150_000)
    vi.useRealTimers()
    expect(h.last()?.status).toBe('failed')
    expect(h.errors).toEqual(['timeout'])
  })

  it('ignores events that arrive after the panel was stopped', () => {
    const h = harness()
    const controller = new AbortController()
    let send: (event: PanelEvent) => void = () => undefined
    runPanel(
      newPanelView('p9', request),
      request,
      { ...h.deps, stream: (_payload, onEvent) => (send = onEvent) },
      controller.signal,
    )
    controller.abort()
    send({ event: 'part', data: { index: 0, part: { kind: 'heading', text: 'Late' } } })
    expect(h.last()?.parts).toHaveLength(0)
  })
})
