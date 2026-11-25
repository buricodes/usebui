import { truncate } from '@/lib/text'
import type { ActKind, ActStep } from '@/types/api/models.generated'

const DONE_LOG_LIMIT = 40
const LABEL_CHARS = 40
const SAID_CHARS = 80
const DONE_LINE_CHARS = 400
const NOTE_PREFIX = 'noted: '
const OBSERVED_LINES = 2
const OBSERVED_CHARS = 160

export const REF_NOT_FOUND = 'ref not found'
const NO_VISIBLE_CHANGE = 'ok, no visible change'

function refOf(step: ActStep): string {
  if (!step.ref) return ''
  return step.ref.startsWith('#') ? step.ref : `#${step.ref}`
}

function at(step: ActStep): string {
  return step.x !== undefined && step.y !== undefined ? `at ${step.x},${step.y}` : ''
}

function target(step: ActStep): string {
  return refOf(step) || at(step)
}

function destination(step: ActStep): string {
  if (step.toRef) return `to ${step.toRef.startsWith('#') ? step.toRef : `#${step.toRef}`}`
  return step.toX !== undefined && step.toY !== undefined ? `to ${step.toX},${step.toY}` : ''
}

function clickName(step: ActStep): string {
  if (step.right) return 'right click'
  return (step.count ?? 1) > 1 ? 'double click' : 'click'
}

function tabOf(step: ActStep): string {
  return step.tabId === undefined ? '' : `tab ${step.tabId}`
}

function quoted(text: string | undefined, max: number): string {
  return text ? `"${truncate(text, max)}"` : ''
}

function saidQuote(text: string | undefined): string {
  const said = quoted(text, SAID_CHARS)
  const asks = text?.trim().endsWith('?') && !said.endsWith('?"')
  return asks ? `${said.slice(0, -1)}?"` : said
}

const DESCRIBERS: Record<ActKind, (step: ActStep) => string[]> = {
  say: (step) => ['said', saidQuote(step.text)],
  point: (step) => ['point', target(step), quoted(step.text, LABEL_CHARS)],
  click: (step) => [clickName(step), target(step), quoted(step.text, LABEL_CHARS)],
  hover: (step) => ['hover', target(step), quoted(step.text, LABEL_CHARS)],
  target: (step) => ['target', target(step), quoted(step.text, LABEL_CHARS)],
  drag: (step) => ['drag', target(step), destination(step)],
  type: (step) => ['type', quoted(step.value ?? step.text, LABEL_CHARS)],
  back: () => ['back'],
  forward: () => ['forward'],
  newtab: (step) => ['newtab', step.url ?? ''],
  switchtab: (step) => ['switchtab', tabOf(step)],
  closetab: (step) => ['closetab', tabOf(step)],
  helper: (step) => ['helper', step.value ?? '', quoted(step.text, LABEL_CHARS)],
  tell: (step) => ['tell', step.value ?? '', quoted(step.text, SAID_CHARS)],
  fill: (step) => ['fill', refOf(step)],
  press: (step) => ['press', step.key ?? step.value ?? '', step.ref ? `on ${refOf(step)}` : ''],
  scroll: (step) => ['scroll', refOf(step) || (step.text ?? '') || String(step.dy ?? '')],
  open: (step) => ['open', step.url ?? ''],
  wait: (step) => ['wait', `${step.value ?? step.text ?? ''}s`],
  handoff: (step) => ['handoff', step.text ?? ''],
  draw: (step) => ['draw', step.text ?? '', target(step), quoted(step.value, LABEL_CHARS)],
  next: (step) => ['next', quoted(step.text, SAID_CHARS)],
  done: (step) => ['done', quoted(step.text, SAID_CHARS)],
}

function describeStep(step: ActStep): string {
  return DESCRIBERS[step.kind](step)
    .filter((part) => part !== '')
    .join(' ')
}

export function outcomeLine(step: ActStep, result: string): string {
  const described = describeStep(step)
  return result ? `${described}: ${result}` : described
}

export function noteLine(next: ActStep): string | null {
  const text = next.text?.trim()
  return text
    ? truncate(`${NOTE_PREFIX}${quoted(text, DONE_LINE_CHARS)}`, DONE_LINE_CHARS - 1)
    : null
}

const NOT_ACTIONS = ['said ', 'next ', 'done ', 'handoff ', 'draw ', NOTE_PREFIX]

export function isActionLine(line: string): boolean {
  return !NOT_ACTIONS.some((start) => line.startsWith(start))
}

export function endedUnchanged(lines: string[]): boolean {
  const last = lines.filter(isActionLine).at(-1)
  return last?.endsWith(NO_VISIBLE_CHANGE) ?? false
}

export function trimDoneLog(lines: string[], limit = DONE_LOG_LIMIT): string[] {
  return lines.slice(-limit)
}

export function observedChange(lines: string[]): string {
  if (lines.length === 0) return NO_VISIBLE_CHANGE
  return `ok, ${truncate(lines.slice(0, OBSERVED_LINES).join('; '), OBSERVED_CHARS)}`
}
