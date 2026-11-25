import { describe, expect, it } from 'vitest'

import {
  CARD_LINGER_MS,
  cleanNote,
  glanceCards,
  humaniseLine,
  spokenSummary,
  visibleCards,
  withImage,
  withTrail,
} from './taskCards'
import type { TaskCard } from './taskCards'

describe('humaniseLine', () => {
  it.each([
    ['click #12 "Compose": ok, dialog opened', 'Clicked "Compose"'],
    ['double click at 320,200: ok', 'Double clicked'],
    ['fill #7: value set', 'Filled in a field'],
    ['press Enter on #3: ok', 'Pressed Enter'],
    ['open https://mail.test/inbox: ok, opening', 'Opened mail.test'],
    ['said "Opening your inbox"', 'Opening your inbox'],
    ['click #40: ref not found', 'Tried: clicked'],
    ['newtab https://a.test: ok', 'Opened a new tab'],
    ['draw box at 640,215 "pick any model": ok, drew a box', 'Drew on "pick any model"'],
    ['mystery thing', 'mystery thing'],
  ])('%s', (line, human) => {
    expect(humaniseLine(line)).toBe(human)
  })
})

const card = (fields: Partial<TaskCard>): TaskCard => ({
  taskId: 't',
  tabId: 1,
  goal: 'g',
  step: '',
  rounds: 1,
  activity: 'acting',
  background: false,
  startedAt: 0,
  ...fields,
})

describe('visibleCards', () => {
  it('drops a finished foreground card after a few seconds but keeps background chips', () => {
    const cards = [
      card({ taskId: 'fg', activity: 'done', endedAt: 1000 }),
      card({ taskId: 'bg', activity: 'done', endedAt: 1000, background: true }),
    ]
    expect(visibleCards(cards, 1000 + CARD_LINGER_MS - 1).map((shown) => shown.taskId)).toEqual([
      'fg',
      'bg',
    ])
    expect(visibleCards(cards, 1000 + CARD_LINGER_MS).map((shown) => shown.taskId)).toEqual(['bg'])
  })

  it('lists running ones first, newest first, then finished helpers', () => {
    const cards = [
      card({ taskId: 'old done', activity: 'done', background: true, startedAt: 1 }),
      card({ taskId: 'a', startedAt: 2 }),
      card({ taskId: 'b', startedAt: 3 }),
      card({ taskId: 'c', startedAt: 4 }),
    ]
    expect(visibleCards(cards, 10).map((shown) => shown.taskId)).toEqual([
      'c',
      'b',
      'a',
      'old done',
    ])
  })
})

describe('withTrail', () => {
  it('adds steps, skips a repeat and keeps the newest eight', () => {
    expect(withTrail(['Clicked "A"'], 'Clicked "A"')).toEqual(['Clicked "A"'])
    let trail: string[] = []
    for (let step = 0; step < 10; step++) trail = withTrail(trail, `step ${step}`)
    expect(trail).toHaveLength(8)
    expect(trail[0]).toBe('step 2')
  })
})

describe('withImage', () => {
  it('keeps each page picture once', () => {
    const image = { src: 'https://img/a.jpg', title: 'A', url: 'https://shop/a' }
    const once = withImage(undefined, image)
    expect(withImage(once, image)).toBe(once)
    expect(
      withImage(once, { ...image, src: 'https://img/b.jpg', url: 'https://shop/b' }),
    ).toHaveLength(2)
  })
})

describe('cleanNote', () => {
  it('drops the noted prefix and quote marks however they come', () => {
    expect(cleanNote('noted: "Noted: Action 4 ₹24,990"')).toBe('Action 4 ₹24,990')
    expect(cleanNote('Found the price')).toBe('Found the price')
  })
})

describe('spokenSummary', () => {
  it('reads a report aloud without links, tables or markdown', () => {
    const report =
      'Compared both Green Soul desks on Amazon.in. Imperium (https://www.amazon.in/dp/B0D66XX9H4): **₹16,990**.\n| Price | ₹1 |'
    expect(spokenSummary(report)).toBe(
      'Compared both Green Soul desks on Amazon.in. Imperium ₹16,990.',
    )
  })
})

describe('glanceCards', () => {
  it('lists running errands only', () => {
    const errand = card({ taskId: 'a', background: true, activity: 'acting' })
    const finished = card({ taskId: 'b', background: true, activity: 'done' })
    expect(glanceCards([errand, finished])).toEqual([errand])
  })

  it('stays quiet while Bui drives the page itself', () => {
    const errand = card({ taskId: 'a', background: true, activity: 'acting' })
    const main = card({ taskId: 'b', background: false, activity: 'thinking' })
    expect(glanceCards([errand, main])).toEqual([])
  })
})
