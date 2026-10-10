import { makeBackendError } from '@/lib/backendError'
import type { BackendError } from '@/lib/backendError'
import { hostOf } from '@/lib/hostOf'
import { streamPanel } from '@/services/panel'
import { readPagesInBackground } from '@/services/research/researchClient'
import type { PanelEvent } from '@/services/panel'
import type {
  ConversationTurn,
  PageRead,
  PanelCitation,
  PanelPartKind,
  PanelPayload,
  ResearchedPage,
} from '@/types/api/models.generated'

import type { PanelPart } from './parts/panelPart'
import { toPanelPart } from './parts/toPanelPart'

export type PanelStatus = 'building' | 'ready' | 'failed'

export type PanelSource = {
  title: string
  host: string
  url?: string
  site?: string
  icon?: string
}

export type Citations = Record<string, PanelCitation>

export type PendingPart = { kind: PanelPartKind; part?: PanelPart }

export type PanelView = {
  id: string
  goal: string
  request?: PanelRequest
  parts: PanelPart[]
  citations: Citations
  pending?: PendingPart
  activity?: string
  web: PanelCitation[]
  read: PanelCitation[]
  status: PanelStatus
  source: PanelSource
  conversation: ConversationTurn[]
}

export type PanelRequest = {
  goal: string
  page: PageRead
  historySummary?: string
  recentTurns: ConversationTurn[]
  previous?: string
}

type RunDeps = {
  update: (view: PanelView) => void
  onReady: (view: PanelView) => void
  showError: (error: BackendError) => void
  stream?: typeof streamPanel
  readLinks?: typeof readPagesInBackground
}

const UNREADABLE = 'This page could not be opened.'
const SILENCE_LIMIT_MS = 150_000

function readActivity(count: number): string {
  return count === 1 ? 'Reading a linked page' : `Reading ${count} linked pages`
}

async function readLinked(
  pages: PanelCitation[],
  read: typeof readPagesInBackground,
): Promise<ResearchedPage[]> {
  const found = await read(pages.map((page) => page.url))
  const byUrl = new Map(found.map((page) => [page.url, page]))
  return pages.map(
    (page) => byUrl.get(page.url) ?? { url: page.url, title: page.title, text: UNREADABLE },
  )
}

function sourceOf(page: PageRead): PanelSource {
  return {
    title: page.title,
    host: hostOf(page.url),
    url: page.url,
    ...(page.site ? { site: page.site } : {}),
    ...(page.icon ? { icon: page.icon } : {}),
  }
}

export function newPanelView(id: string, request: PanelRequest): PanelView {
  return {
    id,
    goal: request.goal,
    request,
    parts: [],
    citations: {},
    web: [],
    read: [],
    status: 'building',
    source: sourceOf(request.page),
    conversation: request.recentTurns,
  }
}

function settle(view: PanelView): PanelView {
  return { ...view, pending: undefined, activity: undefined }
}

function stopped(view: PanelView): PanelView {
  return { ...settle(view), status: 'failed' }
}

type EventData<E extends PanelEvent['event']> = Extract<PanelEvent, { event: E }>['data']

function withCitations(view: PanelView, citations: PanelCitation[] | undefined): PanelView {
  if (!citations?.length) return view
  const cited = citations.map((citation) => [citation.id, citation])
  return { ...view, citations: { ...view.citations, ...Object.fromEntries(cited) } }
}

const APPLY: { [E in PanelEvent['event']]: (data: EventData<E>, view: PanelView) => PanelView } = {
  activity: (data, view) => ({ ...view, activity: data.text }),
  read: (data, view) =>
    withCitations(
      {
        ...view,
        pending: undefined,
        read: [...view.read, ...data.pages],
        activity: readActivity(data.pages.length),
      },
      data.pages,
    ),
  web: (data, view) => withCitations({ ...view, web: [...view.web, ...data.pages] }, data.pages),
  start: (data, view) => ({ ...view, pending: { kind: data.kind } }),
  delta: (data, view) => {
    const part = toPanelPart(data.part)
    return part
      ? withCitations({ ...view, pending: { kind: part.kind, part } }, data.citations)
      : view
  },
  part: (data, view) => {
    const part = toPanelPart(data.part)
    return part
      ? withCitations({ ...settle(view), parts: [...view.parts, part] }, data.citations)
      : settle(view)
  },
  done: (_data, view) =>
    view.parts.length > 0 ? { ...settle(view), status: 'ready' } : stopped(view),
  error: (_data, view) => stopped(view),
}

function applyEvent(event: PanelEvent, view: PanelView): PanelView {
  const apply = APPLY[event.event] as (data: PanelEvent['data'], view: PanelView) => PanelView
  return apply(event.data, view)
}

function payloadFor(request: PanelRequest, linked?: ResearchedPage[]): PanelPayload {
  return {
    goal: request.goal,
    page: request.page,
    historySummary: request.historySummary,
    recentTurns: request.recentTurns.length > 0 ? request.recentTurns : undefined,
    linked,
    previous: request.previous,
  }
}

export function runPanel(
  start: PanelView,
  request: PanelRequest,
  deps: RunDeps,
  signal: AbortSignal,
) {
  let view = start
  const stream = deps.stream ?? streamPanel
  const show = (next: PanelView) => {
    view = next
    deps.update(view)
    if (view.status === 'ready') deps.onReady(view)
  }
  const stop = () => {
    clearTimeout(silence)
    if (view.status === 'building') show(stopped(view))
  }
  const onSilence = () => {
    if (view.status !== 'building') return
    deps.showError(makeBackendError('timeout', { detail: 'panel stream went quiet' }))
    stop()
  }
  let silence = setTimeout(onSilence, SILENCE_LIMIT_MS)
  const onEvent = (event: PanelEvent) => {
    if (view.status !== 'building' || signal.aborted) return
    clearTimeout(silence)
    silence = setTimeout(onSilence, SILENCE_LIMIT_MS)
    if (event.event === 'error') deps.showError(event.data)
    show(applyEvent(event, view))
    if (view.status !== 'building') clearTimeout(silence)
    if (event.event === 'read') {
      void readLinked(event.data.pages, deps.readLinks ?? readPagesInBackground).then((linked) => {
        if (!signal.aborted) stream(payloadFor(request, linked), onEvent, signal)
      })
    }
  }
  signal.addEventListener('abort', stop, { once: true })
  stream(payloadFor(request), onEvent, signal)
}
