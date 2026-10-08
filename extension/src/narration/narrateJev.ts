import type { JevLoopEnding, JevLoopOutcome, JevStepRecord } from '@/execution/jevTypes'
import type { ExecutionStep } from '@/execution/stepTypes'
import type { ObservationEvent } from '@/execution/outcome'
import { actedIn } from '@/execution/jevSummary'

import { oneOf } from './oneOf'

export type NarratedMessage = {
  speech?: string
}

const MAX_SPOKEN_LABEL_CHARS = 40

function speak(text: string): NarratedMessage {
  return { speech: text }
}

function describeStuck(events: ObservationEvent[]): string {
  if (events.some((event) => event.type === 'TargetNotFound')) {
    return oneOf(
      "I can't spot that anywhere on this page. Can you point me a bit closer?",
      "That one's playing hide and seek with me. Point me at it?",
    )
  }
  return oneOf(
    "I tried that and the page didn't budge. Which button or field did you mean?",
    'I poked it and nothing happened. Point me at the exact spot?',
  )
}

export function narrateJevCrash(): NarratedMessage {
  return speak(
    oneOf(
      'Oops, I tripped over something there. Want me to try again?',
      'Well, that went sideways. Shall I have another go?',
    ),
  )
}

export function narrateJevRescue(): NarratedMessage {
  return speak(
    oneOf(
      "Can't see the way from here, so I'm off to explore the site for it.",
      "It's not on this page, so I'll have a look around the site.",
    ),
  )
}

function spokenLabel(step: JevStepRecord): string {
  const label = step.targetLabel
  return label && label.length <= MAX_SPOKEN_LABEL_CHARS ? `"${label}"` : 'that'
}

const BLOCKER_LINES: Record<string, string> = {
  login:
    "Looks like you've been logged out, so I've stopped there. Log back in and give me a shout.",
  captcha: "The page wants proof you're human, and that's the one thing I can't fake. Over to you.",
  permission: "That needs a permission or a payment I can't give, so I'm leaving it there.",
  validation_error:
    "The form's grumbling about something, so I stopped. Have a look at the error it's showing.",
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
      ? `I typed into ${label}, but it didn't stick.`
      : `I typed into ${label}, but it's not quite done yet.`
  }
  if (step.action.type === 'click') {
    return nothingChanged
      ? oneOf(
          `I clicked ${label} and... nothing.`,
          `Clicked ${label}, and the page didn't even blink.`,
        )
      : `I clicked ${label}, but that didn't quite finish the job.`
  }
  return fallback
}

export function narrateJevStep(step: ExecutionStep): NarratedMessage | null {
  const { action, verification } = step
  if (verification.trustedInput === 'blocked') {
    return speak(
      oneOf(
        "Another extension on this page won't let me take the controls, so I'm doing it the plain way.",
        "Heads up, another extension here is blocking my proper controls, so I'm trying it the simple way.",
      ),
    )
  }
  if (verification.targetFound === false) {
    const thing = spokenTarget(step.targetLabel)
    return speak(
      oneOf(
        `Hmm, looks like ${thing} isn't here. Let me try another way.`,
        `${capitalised(thing)} is playing hide and seek with me. Trying something else.`,
        `I can't get at ${thing} from here, so I'll come at it differently.`,
      ),
    )
  }
  if (action.type === 'fill' && verification.fieldValueConfirmed === false) {
    return speak("I typed that in, but it didn't stick.")
  }
  return null
}

const LABEL_PATTERN = /^([a-z ]+?) "(.*)"$/
const MAX_SPOKEN_NAME_CHARS = 40

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function spokenTarget(label: string | undefined): string {
  const match = label?.match(LABEL_PATTERN)
  if (!match) return 'that one'
  const [, role = '', name = ''] = match
  if (!name || name.length > MAX_SPOKEN_NAME_CHARS) return `that ${role}`
  return `the ${name} ${role}`
}

type EndingLine = (outcome: JevLoopOutcome) => string | null

function labelOf(outcome: JevLoopOutcome, fallback: string): string {
  return outcome.detail?.label ?? fallback
}

function alreadyDone(): string {
  return oneOf(
    "Looks like that's already done.",
    "Good news, that's already sorted.",
    "Nothing to do there, it's already done.",
  )
}

function doneLine(outcome: JevLoopOutcome): string {
  return actedIn(outcome)
    ? oneOf('Done and dusted.', 'All done!', 'There you go, sorted.')
    : alreadyDone()
}

function stuckLine(outcome: JevLoopOutcome): string {
  const events = outcome.lastInteraction?.events ?? []
  return actedIn(outcome)
    ? describeObservedStuck(outcome.steps.at(-1), describeStuck(events))
    : oneOf(
        "I can't see a way to do that from here.",
        "I'm stumped, I can't find a way in from here.",
      )
}

function noActionLine(outcome: JevLoopOutcome): string {
  const typing =
    outcome.finalDecision?.action === 'fill' || outcome.finalDecision?.action === 'search'
  return typing
    ? oneOf(
        "I'm not sure what to type there. What should it say?",
        'What would you like me to put in there?',
      )
    : oneOf(
        "I'm not sure what the next step is. Can you point me at it?",
        "I've lost the trail here. Point me at the next bit?",
      )
}

function ambiguousLine(outcome: JevLoopOutcome): string {
  const [first, second] = outcome.detail?.options ?? []
  if (!first || !second) return "I'm not sure which one you mean. Point me at it?"
  const a = shortOption(first)
  const b = shortOption(second)
  return oneOf(
    `Which one do you mean, ${a} or ${b}?`,
    `Two of these look right: ${a}, or ${b}. Which one?`,
  )
}

function refusedLine(outcome: JevLoopOutcome): string {
  const label = labelOf(outcome, 'that')
  if (outcome.detail?.reason === 'secret-field') {
    return 'Passwords and card numbers are yours to type, not mine.'
  }
  return outcome.detail?.reason === 'payment'
    ? `That's a payment step, so "${label}" is all yours.`
    : `That changes your account settings, so I'll leave "${label}" to you.`
}

const ENDING_LINES: Record<JevLoopEnding, EndingLine> = {
  done: doneLine,
  'goal-reached': doneLine,
  'repeated-done': alreadyDone,
  'not-actionable': (outcome) =>
    actedIn(outcome)
      ? oneOf(
          "That's as far as I can take it on this page.",
          "I've gone as far as this page lets me.",
        )
      : oneOf(
          "I can't see anything to do for that here.",
          "Hmm, there's nothing here I can do that with.",
        ),
  stuck: stuckLine,
  'repeated-stuck': stuckLine,
  'no-action': noActionLine,
  'request-failed': (outcome) =>
    outcome.detail?.error?.message ?? 'My brain hiccupped on the next step. Try again?',
  error: () =>
    oneOf(
      'Oops, that went sideways. Want me to try again?',
      "Well, that didn't go to plan. Another go?",
    ),
  capped: () =>
    oneOf(
      "I've done a fair few steps already. Want me to keep going?",
      'Quite a few steps in now. Shall I carry on?',
    ),
  blocked: (outcome) =>
    BLOCKER_LINES[outcome.detail?.blocker ?? ''] ??
    "Something on the page is in the way, so I've stopped there.",
  'no-target': (outcome) =>
    actedIn(outcome)
      ? oneOf(
          "I can't find the next bit I need on this page.",
          "I've lost the trail, I can't find the next bit here.",
        )
      : oneOf("I can't spot that on this page.", "That one's hiding from me, I can't see it here."),
  ambiguous: ambiguousLine,
  refused: refusedLine,
  'demo-stopped': (outcome) =>
    `That's the whole process, right up to "${labelOf(outcome, 'the last button')}". I stopped before pressing it, so nothing's saved.`,
  'left-for-user': (outcome) => {
    const label = labelOf(outcome, 'the last button')
    return oneOf(
      `All filled in. I've left "${label}" for you to press.`,
      `That's ready for you. "${label}" is all yours.`,
    )
  },
  'needs-consent': (outcome) => {
    const label = labelOf(outcome, 'that')
    return oneOf(`Ready to press "${label}". Shall I go ahead?`, `Want me to hit "${label}"?`)
  },
  'no-field': () => "I can't see a field to type into yet. Is the form open?",
  'partly-done': () =>
    "Got some of it done, but I'm not sure it's all there. Mind having a quick look?",
  unverified: () =>
    "Done that, but the page isn't showing me any proof it worked. Worth a quick look.",
  'value-lost': (outcome) =>
    `I set "${labelOf(outcome, 'one of the fields')}", but it slipped back to what it was. That bit's not done, can you have a look?`,
  aborted: () => null,
}

export function narrateJevEnding(outcome: JevLoopOutcome): NarratedMessage | null {
  const line = ENDING_LINES[outcome.ending](outcome)
  return line ? speak(line) : null
}
