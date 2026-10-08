import type { TaskOutcome } from '@/session/lastInteraction'
import { truncate } from '@/lib/text'
import type { JevLoopEnding, JevLoopOutcome, JevStepRecord } from '@/execution/jevTypes'

const MAX_VALUE_CHARS = 80
const MAX_NOTE_CHARS = 400

function quote(text: string): string {
  return `"${truncate(text, MAX_VALUE_CHARS)}"`
}

function describeResult(step: JevStepRecord): string {
  const { action, verification, events } = step
  if (verification.targetFound === false) return ' (not found on the page)'
  if (action.type === 'fill' && verification.fieldValueConfirmed === false) return " (didn't take)"
  const opened = events.find((event) => event.type === 'ModalOpened')
  if (opened && opened.type === 'ModalOpened') return `, which opened ${quote(opened.label)}`
  if (step.changes.length === 0 && step.tripwires.length === 0)
    return ' (nothing changed on the page)'
  return ''
}

export function describeJevStep(step: JevStepRecord): string {
  const { action } = step
  const label = step.targetLabel ? quote(step.targetLabel) : 'an element'
  let text: string
  switch (action.type) {
    case 'click':
      text = `clicked ${label}`
      break
    case 'fill':
      text = `typed ${quote(action.value)} into ${label}`
      break
    case 'scroll':
      text = `scrolled to ${label}`
      break
    case 'point':
      text = `pointed at ${label}`
      break
    case 'search':
      text = `searched for ${quote(action.query)}`
      break
    case 'press':
      text = `pressed ${action.key} on ${label}`
      break
    case 'check':
      text = `turned on ${label}`
      break
    case 'uncheck':
      text = `turned off ${label}`
      break
    case 'back':
      text = 'went back to the previous page'
      break
    case 'slide':
      text = `moved ${label} to ${action.to}`
      break
  }
  return text + describeResult(step)
}

const ENDING_DESCRIPTIONS: Record<JevLoopEnding, string> = {
  done: 'finished, the goal looked complete',
  'goal-reached': 'finished, the goal looked complete',
  'repeated-done': 'stopped because the next step repeated one already done, so it looked complete',
  'not-actionable': 'stopped, nothing more to do on this page',
  stuck: 'stopped, stuck without a way forward',
  'repeated-stuck': 'stopped, stuck repeating a step that did not work',
  'no-action': 'stopped, could not work out the next action or the value to type',
  'request-failed': 'stopped, the next step could not be decided (request failed)',
  error: 'stopped by an error while acting',
  capped: 'stopped after the maximum number of steps, not finished',
  aborted: 'interrupted by the user speaking again',
  blocked: 'stopped, something on the page blocked it (login, permission, captcha or a form error)',
  'no-target': 'stopped, nothing on the page matched the next step',
  ambiguous: 'stopped to ask the user which of two similar elements they meant',
  refused:
    'stopped, the next click was a payment or account step or a secret field, which Bui never does',
  'demo-stopped': 'demo finished: stopped before the final button, nothing was saved or sent',
  'left-for-user':
    'finished: everything is filled in and the final button is left for the user, as they asked to keep it as a draft',
  'needs-consent':
    'paused before a final button the user did not ask for; a yes covers that one button only (repeat the same goal, keep its limits, with that finalAction)',
  'no-field': 'stopped, Jev wanted to type but no text field was on the page, even after waiting',
  'partly-done':
    'stopped, Jev chose done but its own score said the request was not fully complete',
  unverified:
    'stopped, the goal looked done but nothing on the page confirmed the last step worked',
  'value-lost':
    'stopped, a field Bui had set went back to its earlier value and was not set again, so the task is not finished',
}

const ON_PAGE_ACTIONS = new Set(['fill', 'slide', 'check', 'uncheck', 'press'])

export function workedOnThisPage(outcome: JevLoopOutcome): boolean {
  const wanted = outcome.finalDecision?.action
  return (
    outcome.steps.some((step) => ON_PAGE_ACTIONS.has(step.action.type)) ||
    (!!wanted && ON_PAGE_ACTIONS.has(wanted))
  )
}

export function describeEndingContext(outcome: JevLoopOutcome): string {
  const last = outcome.steps.at(-1)
  const options = outcome.detail?.options
  const wanted = outcome.finalDecision
  const target = wanted?.targetRanking?.[0]?.label
  return [
    last ? `Last step: ${describeJevStep(last)}.` : '',
    wanted && target ? `It was trying to ${wanted.action} ${target}.` : '',
    options?.length ? `The look-alike choices: ${options.join(' or ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export function actedIn(outcome: JevLoopOutcome): boolean {
  return outcome.steps.length > 0 || outcome.stepsBeforeResume > 0
}

export function describeEnding(outcome: JevLoopOutcome): string {
  const label = outcome.detail?.label
  const verb = outcome.detail?.verb
  const detail = label ? ` (button "${label}"${verb ? `, a final ${verb} step` : ''})` : ''
  return ENDING_DESCRIPTIONS[outcome.ending] + detail
}

export function toTaskOutcome(outcome: JevLoopOutcome, spokenEnding: string): TaskOutcome {
  const described = describeEnding(outcome)
  const last = outcome.lastInteraction
  return {
    userRequest: outcome.goal,
    action: last?.action,
    verification: last?.verification,
    events: last?.events,
    contextChanges: last?.contextChanges,
    tripwires: last?.tripwires,
    steps: outcome.steps.map(describeJevStep),
    outcome: spokenEnding ? `${described}. Bui said: "${spokenEnding}"` : described,
  }
}

export function describeTaskForMemory(task: TaskOutcome): string {
  const steps = task.steps.length > 0 ? task.steps.join('; ') : 'no steps taken'
  const note = `[Then did: ${steps}. Ended: ${task.outcome}]`
  return note.length > MAX_NOTE_CHARS ? `${note.slice(0, MAX_NOTE_CHARS - 2)}…]` : note
}
