import { buildContextSnapshot } from '@/browser/context/domTree'
import { truncate } from '@/lib/text'
import { BUI_JOURNEY_PAGE_MESSAGE, BUI_JOURNEY_TAKE_MESSAGE } from '@/services/journey/protocol'
import type { ContextNode } from '@/types/browserContext'
import type {
  JourneyPage,
  JourneyPageMessage,
  RecordedJourney,
  RecordedPage,
} from '@/services/journey/protocol'

import {
  currentPageChanges,
  startContextChangeWatcher,
  stopContextChangeWatcher,
} from './contextChangeWatcher'
import { collapseRepeatedBlocks } from './journeyDedupe'
import { contentOf } from './pageChangeLog'
import type { PageChange } from './pageChangeLog'

const PAGE_CONTENT_NODES = 400
const PASS_THROUGH_MS = 3000
const PAGE_SETTLE_MS = 1500
const INTERACTION_EVENTS = ['pointerdown', 'keydown', 'input'] as const

export type RecordedTurn = { pageChanges: PageChange[]; journey: JourneyPage[] }

let recording = false
let page: RecordedPage | null = null
let settleTimer: ReturnType<typeof setTimeout> | null = null

function send(message: { type: string }) {
  return chrome.runtime.sendMessage(message).catch(() => undefined)
}

function report() {
  if (!page) return
  const message: JourneyPageMessage = { type: BUI_JOURNEY_PAGE_MESSAGE, page }
  void send(message)
}

function pageContent(): ContextNode | undefined {
  return contentOf(buildContextSnapshot().tree, PAGE_CONTENT_NODES)
}

function watchPage() {
  startContextChangeWatcher({
    onChange: () => {
      if (page) page.changes = currentPageChanges()
      report()
    },
    onAddressChange: () => {
      endPage()
      beginPage()
    },
  })
}

function stopSettling() {
  if (settleTimer) clearTimeout(settleTimer)
  settleTimer = null
  for (const type of INTERACTION_EVENTS) {
    document.removeEventListener(type, stopSettling, { capture: true })
  }
}

function settle() {
  stopSettling()
  if (!page) return
  stopContextChangeWatcher()
  page.title = document.title
  page.content = pageContent()
  page.changes = []
  watchPage()
  report()
}

function beginPage() {
  page = {
    id: crypto.randomUUID(),
    title: document.title,
    address: `${window.location.host}${window.location.pathname}${window.location.search}`,
    arrivedAt: Date.now(),
    content: pageContent(),
    changes: [],
  }
  watchPage()
  report()
  settleTimer = setTimeout(settle, PAGE_SETTLE_MS)
  for (const type of INTERACTION_EVENTS) {
    document.addEventListener(type, stopSettling, { capture: true, passive: true })
  }
}

function endPage(): RecordedPage | null {
  stopSettling()
  const ended = page
  if (!ended) return null
  ended.changes = stopContextChangeWatcher()
  page = null
  const message: JourneyPageMessage = { type: BUI_JOURNEY_PAGE_MESSAGE, page: ended }
  void send(message)
  return ended
}

function inUse(): boolean {
  return document.visibilityState === 'visible' && document.hasFocus()
}

function followFocus() {
  if (!recording) return
  if (inUse() && !page) beginPage()
  else if (!inUse() && page) endPage()
}

function followFocusSoon() {
  setTimeout(followFocus, 0)
}

const FOCUS_EVENTS = ['visibilitychange', 'focus', 'blur'] as const

function watchFocus(on: boolean) {
  for (const type of FOCUS_EVENTS) {
    const target = type === 'visibilitychange' ? document : window
    if (on) target.addEventListener(type, followFocusSoon)
    else target.removeEventListener(type, followFocusSoon)
  }
}

function toJourneyPage(recorded: RecordedPage, leftAt: number, startedAt: number): JourneyPage {
  const offset = recorded.arrivedAt - startedAt
  const passedThrough =
    recorded.changes.length === 0 && leftAt - recorded.arrivedAt < PASS_THROUGH_MS
  return {
    atMs: offset,
    title: recorded.title,
    address: recorded.address,
    ...(passedThrough ? { passedThrough } : { content: recorded.content }),
    changes: recorded.changes.map((change) => ({ ...change, atMs: change.atMs + offset })),
  }
}

export function startJourneyRecording() {
  if (recording) return
  recording = true
  watchFocus(true)
  if (inUse()) beginPage()
}

export function cancelJourneyRecording() {
  if (!recording) return
  recording = false
  watchFocus(false)
  stopSettling()
  if (page) stopContextChangeWatcher()
  page = null
}

export async function finishJourneyRecording(): Promise<RecordedTurn> {
  stopSettling()
  const current = page
  const pageChanges = current ? stopContextChangeWatcher() : []
  page = null
  recording = false
  watchFocus(false)
  const recorded = (await send({ type: BUI_JOURNEY_TAKE_MESSAGE })) as RecordedJourney | undefined
  if (!recorded || !current) return { pageChanges, journey: [] }
  const offset = current.arrivedAt - recorded.startedAt
  const earlier = recorded.pages
    .filter(
      (recordedPage) =>
        recordedPage.id !== current.id && recordedPage.arrivedAt >= recorded.startedAt,
    )
    .sort((a, b) => a.arrivedAt - b.arrivedAt)
  const journey = earlier.map((recordedPage, index) =>
    toJourneyPage(
      recordedPage,
      earlier[index + 1]?.arrivedAt ?? current.arrivedAt,
      recorded.startedAt,
    ),
  )
  return {
    pageChanges: pageChanges.map((change) => ({ ...change, atMs: change.atMs + offset })),
    journey: collapseRepeatedBlocks(journey, pageContent()),
  }
}

const MAX_ACTIVITY_LINES = 20
const MAX_ACTIVITY_LINE_CHARS = 160

export function describeRecordedTurn({ journey, pageChanges }: RecordedTurn): string[] {
  const lines = journey.flatMap((visited) => [
    `went to "${visited.title}"${visited.passedThrough ? ' (passed through)' : ''}`,
    ...visited.changes.map((change) => `on "${visited.title}": ${change.line}`),
  ])
  if (journey.length > 0) lines.push(`ended on "${document.title}"`)
  lines.push(...pageChanges.map((change) => change.line))
  return lines.slice(0, MAX_ACTIVITY_LINES).map((line) => truncate(line, MAX_ACTIVITY_LINE_CHARS))
}
