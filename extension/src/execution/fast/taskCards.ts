import { truncate } from '@/lib/text'

export type CardActivity = 'thinking' | 'acting' | 'waiting' | 'done' | 'stopped' | 'failed'

export type CardPage = { title: string; host: string }

export type CardImage = { src: string; title: string; url: string }

export type TaskCard = {
  taskId: string
  tabId: number
  goal: string
  step: string
  rounds: number
  activity: CardActivity
  background: boolean
  startedAt: number
  endedAt?: number
  summary?: string
  trail?: string[]
  noted?: string
  page?: CardPage
  images?: CardImage[]
}

export const CARD_LINGER_MS = 4000
const MAX_CARDS = 10
const TRAIL_LENGTH = 8

const MAX_IMAGES = 6

export function withImage(images: CardImage[] | undefined, image: CardImage): CardImage[] {
  const known = images ?? []
  if (known.some((entry) => entry.src === image.src || entry.url === image.url)) return known
  return [...known, image].slice(-MAX_IMAGES)
}

const SPOKEN_CHARS = 180
const LINKS = /\(?https?:\/\/\S+\)?/g

export function spokenSummary(report: string): string {
  const plain = report
    .split('\n')
    .filter((line) => !line.trim().startsWith('|'))
    .join(' ')
    .replace(LINKS, '')
    .replace(/[*#_`>]/g, '')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim()
  const sentences = plain.match(/[^.!?]+[.!?]+/g) ?? [plain]
  let spoken = ''
  for (const sentence of sentences) {
    if (spoken && spoken.length + sentence.length > SPOKEN_CHARS) break
    spoken += sentence
  }
  return truncate(spoken.trim(), SPOKEN_CHARS)
}

export function cleanNote(note: string): string {
  let text = note.trim()
  for (let previous = ''; previous !== text;) {
    previous = text
    text = text
      .replace(/^["'“]+/, '')
      .replace(/["'”]+$/, '')
      .replace(/^noted\s*:\s*/i, '')
      .trim()
  }
  return text
}

export function withTrail(trail: string[] | undefined, line: string): string[] {
  const last = trail?.at(-1)
  if (!line || last === line) return trail ?? []
  return [...(trail ?? []), line].slice(-TRAIL_LENGTH)
}

const STEP_CHARS = 70
const FAILED = /ref not found|refused|could not|did not|unknown key|no target|not a/
const HEAD = /^(double click|right click|\w+)\s*(.*)$/
const QUOTED = /"([^"]*)"/

const VERBS: Record<string, string> = {
  said: 'Said',
  click: 'Clicked',
  'double click': 'Double clicked',
  'right click': 'Right clicked',
  fill: 'Filled in',
  type: 'Typed',
  press: 'Pressed',
  scroll: 'Scrolled',
  open: 'Opened',
  hover: 'Hovered over',
  drag: 'Dragged',
  point: 'Pointed at',
  target: 'Showed you',
  wait: 'Waited',
  back: 'Went back',
  forward: 'Went forward',
  newtab: 'Opened a new tab',
  switchtab: 'Switched tabs',
  closetab: 'Closed a tab',
  background: 'Started a helper',
  draw: 'Drew on',
}

function objectOf(verb: string, rest: string): string {
  const quoted = QUOTED.exec(rest)?.[1]
  if (quoted) return verb === 'said' ? quoted : `"${quoted}"`
  if (verb === 'fill') return 'a field'
  if (verb === 'press') return rest.split(' on ')[0] ?? ''
  if (verb === 'open') return rest.replace(/^https?:\/\//, '').split('/')[0] ?? ''
  return ''
}

export function humaniseLine(line: string): string {
  const split = line.indexOf(': ')
  const head = split === -1 ? line.trim() : line.slice(0, split)
  const match = HEAD.exec(head)
  const verb = match?.[1] ?? ''
  const known = VERBS[verb]
  if (!match || !known) return truncate(line, STEP_CHARS)
  const object = objectOf(verb, match[2] ?? '')
  const said = verb === 'said' ? object : [known, object].filter(Boolean).join(' ')
  const failed = split !== -1 && FAILED.test(line.slice(split + 2))
  return truncate(failed ? `Tried: ${said.toLowerCase()}` : said, STEP_CHARS)
}

export function isFinished(card: TaskCard): boolean {
  return card.activity === 'done' || card.activity === 'stopped' || card.activity === 'failed'
}

export function glanceCards(cards: TaskCard[]): TaskCard[] {
  const running = cards.filter((card) => !isFinished(card))
  if (running.some((card) => !card.background)) return []
  return running
}

export function visibleCards(cards: TaskCard[], now: number): TaskCard[] {
  const shown = cards.filter(
    (card) => card.background || !isFinished(card) || now - (card.endedAt ?? now) < CARD_LINGER_MS,
  )
  const running = shown.filter((card) => !isFinished(card))
  const finished = shown.filter(isFinished)
  const byStart = (a: TaskCard, b: TaskCard) => b.startedAt - a.startedAt
  return [...running.sort(byStart), ...finished.sort(byStart)].slice(0, MAX_CARDS)
}
