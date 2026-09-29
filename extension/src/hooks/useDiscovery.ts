import { useEffect, useRef, useState } from 'react'

import { extractPage } from '@/discovery/extractPage'
import { shortTitle } from '@/discovery/pageName'
import {
  BUI_DISCOVERY_EVENT_MESSAGE,
  BUI_DISCOVERY_PARSE_MESSAGE,
  cancelDiscovery,
  startDiscovery,
} from '@/services/discovery'
import type { DiscoveryEventMessage, DiscoveryParseRequest } from '@/services/discovery'
import { showErrorNotice } from '@/lib/errorNotice'
import type { DiscoveryCandidate, DiscoveryUpdate } from '@/types/discovery'

type UseDiscoveryOptions = {
  announce: (line: string) => void
}

function spokenTitle(candidate: DiscoveryCandidate): string {
  return shortTitle(candidate.title)
}

const PROGRESS_NUDGE_DELAYS_MS = [5_000, 15_000]

function joinSteps(steps: string[]): string {
  return steps.join(', then ')
}

function describeRecordRoute(result: DiscoveryCandidate, recordAt: number): string {
  const [start] = result.trail
  const before = result.trail.slice(1, recordAt)
  const after = result.trail.slice(recordAt + 1)
  const title = spokenTitle(result)
  const reach =
    before.length > 0
      ? `go to ${joinSteps(before)}, open any one there`
      : 'open any one of the records there'
  const rest = after.length > 0 ? `, then ${joinSteps(after)}` : ''
  return `${title} is part of each individual record, not a page of its own. From ${start}, ${reach}${rest}.`
}

function describeProgress(update: DiscoveryUpdate): string {
  const where = update.trail.at(-1)
  return where && update.trail.length > 1 ? `Still looking, I'm in ${where} now.` : 'Still looking.'
}

function describeOutcome(update: DiscoveryUpdate): string | null {
  const { result, alternatives } = update
  switch (update.status) {
    case 'found': {
      if (!result) return null
      if (result.recordAt !== undefined) return describeRecordRoute(result, result.recordAt)
      const [start, ...hops] = result.trail
      if (!start || hops.length === 0) {
        return `It's right here on this page: ${spokenTitle(result)}.`
      }
      const via = hops.slice(0, -1)
      if (via.length === 0) return `Found it: ${spokenTitle(result)}, linked right from ${start}.`
      return `Found it: ${spokenTitle(result)}. From ${start}, it's under ${joinSteps(via)}.`
    }
    case 'ambiguous': {
      const [other] = alternatives
      if (!result || !other) return null
      return `I found two likely pages, ${spokenTitle(result)} and ${spokenTitle(other)}. Pick the one you meant.`
    }
    case 'not-found': {
      const [closest] = alternatives
      const searched = `I looked through ${update.pagesVisited} pages and couldn't find it.`
      return closest ? `${searched} The closest was ${spokenTitle(closest)}.` : searched
    }
    case 'failed':
      return update.error?.message ?? 'Something went wrong while I was searching the site.'
    default:
      return null
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || target.matches('input, textarea, select')
}

export function useDiscovery({ announce }: UseDiscoveryOptions) {
  const [discovery, setDiscovery] = useState<DiscoveryUpdate | null>(null)
  const jobIdRef = useRef<string | null>(null)
  const latestRef = useRef<DiscoveryUpdate | null>(null)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const announceRef = useRef(announce)
  const onSettledRef = useRef<((update: DiscoveryUpdate) => void) | null>(null)

  useEffect(() => {
    announceRef.current = announce
  })

  useEffect(() => {
    function handleMessage(message: DiscoveryEventMessage) {
      if (message?.type !== BUI_DISCOVERY_EVENT_MESSAGE) return
      if (message.update.jobId !== jobIdRef.current) return
      setDiscovery(message.update)
      latestRef.current = message.update
      if (message.update.error) showErrorNotice(message.update.error)
      const line = describeOutcome(message.update)
      if (line) announceRef.current(line)
      if (message.update.status !== 'exploring' && onSettledRef.current) {
        const onSettled = onSettledRef.current
        onSettledRef.current = null
        onSettled(message.update)
      }
    }
    chrome.runtime.onMessage.addListener(handleMessage)
    return () => chrome.runtime.onMessage.removeListener(handleMessage)
  }, [])

  useEffect(() => {
    function handleParse(
      message: DiscoveryParseRequest,
      _sender: chrome.runtime.MessageSender,
      sendResponse: (response: unknown) => void,
    ) {
      if (message?.type !== BUI_DISCOVERY_PARSE_MESSAGE) return undefined
      if (message.jobId !== jobIdRef.current) return undefined
      const doc = new DOMParser().parseFromString(message.html, 'text/html')
      sendResponse(extractPage(doc, message.url))
      return undefined
    }
    chrome.runtime.onMessage.addListener(handleParse)
    return () => chrome.runtime.onMessage.removeListener(handleParse)
  }, [])

  function start(goal: string, synonyms: string[], onSettled?: (update: DiscoveryUpdate) => void) {
    if (jobIdRef.current) cancelDiscovery(jobIdRef.current)
    onSettledRef.current = onSettled ?? null
    const jobId = crypto.randomUUID()
    jobIdRef.current = jobId
    latestRef.current = null
    setActiveJobId(jobId)
    setDiscovery(null)
    startDiscovery(jobId, goal, synonyms)
  }

  useEffect(() => {
    if (!activeJobId) return
    const timers = PROGRESS_NUDGE_DELAYS_MS.map((delay) =>
      setTimeout(() => {
        const latest = latestRef.current
        if (jobIdRef.current !== activeJobId || latest?.status !== 'exploring') return
        announceRef.current(describeProgress(latest))
      }, delay),
    )
    return () => timers.forEach(clearTimeout)
  }, [activeJobId])

  function cancel() {
    if (jobIdRef.current) cancelDiscovery(jobIdRef.current)
    jobIdRef.current = null
    setDiscovery(null)
  }

  function open(url: string) {
    cancel()
    location.assign(url)
  }

  const resultUrl = discovery?.status === 'exploring' ? undefined : discovery?.result?.url

  useEffect(() => {
    if (!discovery) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        cancel()
        return
      }
      if (event.key !== 'Enter' || !resultUrl || isEditableTarget(event.target)) return
      event.preventDefault()
      open(resultUrl)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discovery !== null, resultUrl])

  return {
    discovery,
    startDiscovery: start,
  }
}
