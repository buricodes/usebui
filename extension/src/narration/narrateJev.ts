import type { ExecutionStep } from '@/execution/executionLoop'
import type { JevLoopOutcome, JevStepRecord } from '@/execution/jevContinuationLoop'

import { describeStuck } from './narrateStep'
import type { NarratedMessage } from './narrateStep'

const MAX_SPOKEN_LABEL_CHARS = 40

function both(text: string): NarratedMessage {
  return { speech: text }
}

function spokenLabel(step: JevStepRecord): string {
  const label = step.targetLabel
  return label && label.length <= MAX_SPOKEN_LABEL_CHARS ? `"${label}"` : 'that'
}

const BLOCKER_LINES: Record<string, string> = {
  login: "It looks like you've been logged out, so I stopped. Log back in and ask me again.",
  captcha: 'The page wants to check you are human, so that one is over to you.',
  permission: 'That needs a permission or a payment I can’t give, so I stopped.',
  validation_error:
    'The page is showing an error on the form, so I stopped. Have a look at what it says.',
}

function shortOption(label: string): string {
  const match = label.match(/^\w+ "(.*)"$/)
  const text = (match?.[1] ?? label).replace(/…$/, '')
  return text.length > MAX_SPOKEN_LABEL_CHARS
    ? `${text.slice(0, MAX_SPOKEN_LABEL_CHARS).trim()}…`
    : text
}

function describeObservedStuck(step: JevStepRecord | undefined, fallback: string): string {
  if (!step) return fallback
  const label = spokenLabel(step)
  const nothingChanged = step.changes.length === 0 && step.tripwires.length === 0
  if (step.action.type === 'fill') {
    return nothingChanged
      ? `I typed into ${label}, but it didn't take.`
      : `I typed into ${label}, but it doesn't look finished yet.`
  }
  if (step.action.type === 'click') {
    return nothingChanged
      ? `I clicked ${label}, but nothing changed on the page.`
      : `I clicked ${label}, but it doesn't look like that finished it.`
  }
  return fallback
}

export function narrateJevStep(step: ExecutionStep): NarratedMessage | null {
  const { action, verification } = step
  if (verification.targetFound === false) return both("I couldn't find that on the page.")
  if (action.type === 'fill' && verification.fieldValueConfirmed === false) {
    return both("I tried typing that in, but it didn't take.")
  }
  return null
}

export function narrateJevEnding(outcome: JevLoopOutcome): NarratedMessage | null {
  const acted = outcome.steps.length > 0
  const events = outcome.lastInteraction?.events ?? []

  switch (outcome.ending) {
    case 'done':
    case 'goal-reached':
      return both(acted ? "That's done." : "Looks like that's already done.")
    case 'repeated-done':
      return both("Looks like that's already done.")
    case 'not-actionable':
      return both(
        acted
          ? "That's as far as I can take it on this page."
          : "I couldn't see anything to do for that here.",
      )
    case 'stuck':
    case 'repeated-stuck':
      return both(
        acted
          ? describeObservedStuck(outcome.steps.at(-1), describeStuck(events))
          : "I couldn't see a way to do that from here.",
      )
    case 'no-action':
      return both(
        outcome.finalDecision?.action === 'fill' || outcome.finalDecision?.action === 'search'
          ? "I couldn't work out what to type there. Can you tell me?"
          : "I couldn't work out the next step. Can you point me at it?",
      )
    case 'request-failed':
      return both(
        outcome.detail?.error?.message ??
          'Something went wrong working out the next step. Try again?',
      )
    case 'error':
      return both('Something went wrong trying to do that.')
    case 'capped':
      return both("I've taken a few steps already. Let me know if you'd like me to keep going.")
    case 'blocked':
      return both(
        BLOCKER_LINES[outcome.detail?.blocker ?? ''] ??
          'Something on the page is in the way, so I stopped.',
      )
    case 'no-target':
      return both(
        acted
          ? "I couldn't find the next thing I needed on this page."
          : "I couldn't find that on this page.",
      )
    case 'ambiguous': {
      const [first, second] = outcome.detail?.options ?? []
      return both(
        first && second
          ? `I'm not sure which one you mean: ${shortOption(first)}, or ${shortOption(second)}?`
          : "I'm not sure which one you mean. Can you point me at it?",
      )
    }
    case 'refused': {
      const label = outcome.detail?.label ?? 'that'
      if (outcome.detail?.reason === 'secret-field') {
        return both("I don't type into password or card fields, so that one's over to you.")
      }
      return both(
        outcome.detail?.reason === 'payment'
          ? `That's a payment step, so I'll leave "${label}" to you.`
          : `That changes your account settings, so I'll leave "${label}" to you.`,
      )
    }
    case 'demo-stopped':
      return both(
        `That's the whole process up to "${outcome.detail?.label ?? 'the last button'}". I've stopped before pressing it, so nothing's been saved.`,
      )
    case 'needs-consent':
      return both(
        `Before I press "${outcome.detail?.label ?? 'that'}", do you want me to go ahead?`,
      )
    case 'no-field':
      return both("I can't see a field to type into yet. Is the form open on your screen?")
    case 'partly-done':
      return both("I've done part of it, but I'm not sure it's all finished. Can you check?")
    case 'unverified':
      return both("I did that, but I can't see anything on the page that confirms it worked.")
    case 'aborted':
      return null
  }
}
