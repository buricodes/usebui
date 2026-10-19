import { useEffect, useRef, useState } from 'react'

import { listen } from '@/messaging'
import { isEditableTarget } from '@/browser/dom'
import { extractPage } from '@/discovery/extractPage'
import { shortTitle } from '@/discovery/pageName'
import {
  BUI_DISCOVERY_EVENT_MESSAGE,
  BUI_DISCOVERY_PARSE_MESSAGE,
  cancelDiscovery,
  startDiscovery,
} from '@/services/discovery'
import type { DiscoveryEventMessage } from '@/services/discovery'
import { showErrorNotice } from '@/lib/errorNotice'
import { oneOf } from '@/narration/oneOf'
import type { DiscoveryCandidate, DiscoveryUpdate } from '@/types/discovery'

type UseDiscoveryOptions = {
  announce: (line: string) => void
}

export type DiscoveryStart = {
  onSettled?: (update: DiscoveryUpdate) => void
  quiet?: boolean
  answerIfMissing?: boolean
}

function spokenTitle(candidate: DiscoveryCandidate): string {
  return shortTitle(candidate.title)
}

const PROGRESS_NUDGE_DELAYS_MS = [5_000, 15_000]

function joinSteps(steps: string[]): string {
  return steps.join(', then ')
}

export function describeRecordRoute(result: DiscoveryCandidate, recordAt: number): string {
  const [start] = result.trail
  const before = result.trail.slice(1, recordAt)
  const after = result.trail.slice(recordAt + 1)
  const title = spokenTitle(result)
  const reach =
    before.length > 0
      ? `go to ${joinSteps(before)}, open any one there`
      : 'open any one of the records there'
  const rest = after.length > 0 ? `, then ${joinSteps(after)}` : ''
  return `To get to ${title} from ${start}, ${reach}${rest}.`
}

function describeProgress(update: DiscoveryUpdate): string {
  const where = update.trail.at(-1)
  return where && update.trail.length > 1
    ? oneOf(`Still hunting, I'm in ${where} now.`, `Still looking, poking around ${where}.`)
    : oneOf('Still looking.', 'Still on the hunt.')
}

function describeOutcome(update: DiscoveryUpdate): string | null {
  const { result, alternatives } = update
  switch (update.status) {
    case 'found': {
      if (!result) return null
      if (result.recordAt !== undefined) return describeRecordRoute(result, result.recordAt)
      const [start, ...hops] = result.trail
      if (!start || hops.length === 0) {
        return `Good news, it's right here on this page: ${spokenTitle(result)}.`
      }
      const via = hops.slice(0, -1)
      if (via.length === 0) return `Found it! ${spokenTitle(result)}, linked right from ${start}.`
      return `Found it! ${spokenTitle(result)}. From ${start}, it's under ${joinSteps(via)}.`
    }
    case 'ambiguous': {
      const [other] = alternatives
      if (!result || !other) return null
      return `Two pages look right: ${spokenTitle(result)} and ${spokenTitle(other)}. Which one did you mean?`
    }
    case 'not-found': {
      const [closest] = alternatives
      return closest
        ? `I couldn't spot that page. The closest thing is ${spokenTitle(closest)}.`
        : "I couldn't spot that page on this site."
    }
    case 'failed':
      return update.error?.message ?? 'My search went a bit sideways. Want me to try again?'
    default:
      return null
  }
}

function discoveryKeys(cancel: () => void, open: (url: string) => void, resultUrl?: string) {
  return (event: KeyboardEvent) => {
    if (event.key === 'Escape') return cancel()
    if (event.key !== 'Enter' || !resultUrl || isEditableTarget(event.target)) return
    event.preventDefault()
    open(resultUrl)
  }
}

function showUpdate(
  update: DiscoveryUpdate,
  setDiscovery: (update: DiscoveryUpdate) => void,
  announce: (line: string) => void,
) {
  setDiscovery(update)
  const line = describeOutcome(update)
  if (line) announce(line)
}

type Reporter = {
  setDiscovery: (update: DiscoveryUpdate) => void
  setIsLookingUp: (lookingUp: boolean) => void
  announce: (line: string) => void
}

function reportUpdate(job: DiscoveryStart, update: DiscoveryUpdate, report: Reporter) {
  if (update.error) showErrorNotice(update.error)
  if (job.quiet) report.setIsLookingUp(update.status === 'exploring')
  else if (job.answerIfMissing && update.status === 'not-found') report.setDiscovery(update)
  else showUpdate(update, report.setDiscovery, report.announce)
}

export function useDiscovery({ announce }: UseDiscoveryOptions) {
  const [discovery, setDiscovery] = useState<DiscoveryUpdate | null>(null)
  const jobIdRef = useRef<string | null>(null)
  const latestRef = useRef<DiscoveryUpdate | null>(null)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const announceRef = useRef(announce)
  const jobRef = useRef<DiscoveryStart>({})
  const [isLookingUp, setIsLookingUp] = useState(false)

  useEffect(() => {
    announceRef.current = announce
  })

  useEffect(() => {
    function handleMessage({ update }: DiscoveryEventMessage) {
      if (update.jobId !== jobIdRef.current) return
      latestRef.current = update
      const { quiet, onSettled } = jobRef.current
      reportUpdate(jobRef.current, update, {
        setDiscovery,
        setIsLookingUp,
        announce: announceRef.current,
      })
      if (update.status === 'exploring' || !onSettled) return
      jobRef.current = { quiet }
      onSettled(update)
    }
    return listen(BUI_DISCOVERY_EVENT_MESSAGE, (message) => {
      handleMessage(message)
      return undefined
    })
  }, [])

  useEffect(
    () =>
      listen(BUI_DISCOVERY_PARSE_MESSAGE, (message) => {
        if (message.jobId !== jobIdRef.current) return undefined
        const doc = new DOMParser().parseFromString(message.html, 'text/html')
        return extractPage(doc, message.url)
      }),
    [],
  )

  function start(goal: string, synonyms: string[], job: DiscoveryStart = {}) {
    if (jobIdRef.current) cancelDiscovery(jobIdRef.current)
    jobRef.current = job
    const jobId = crypto.randomUUID()
    jobIdRef.current = jobId
    latestRef.current = null
    setActiveJobId(job.quiet ? null : jobId)
    setIsLookingUp(job.quiet === true)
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
    setIsLookingUp(false)
    setDiscovery(null)
  }

  function open(url: string) {
    cancel()
    location.assign(url)
  }

  const resultUrl = discovery?.status === 'exploring' ? undefined : discovery?.result?.url

  function stopLookup() {
    if (jobRef.current.quiet) cancel()
  }

  useEffect(() => {
    if (!discovery && !isLookingUp) return
    const handleKeyDown = discoveryKeys(cancel, open, resultUrl)
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [discovery !== null || isLookingUp, resultUrl])

  return { discovery, isLookingUp, startDiscovery: start, openPage: open, stopLookup }
}
