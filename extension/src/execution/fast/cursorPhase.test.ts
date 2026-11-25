import { describe, expect, it } from 'vitest'

import {
  CLIP_GRACE_MS,
  createFastCursor,
  IDLE_CURSOR,
  THINKING_LIMIT_MS,
  cursorLook,
  phaseOf,
  reduceCursor,
} from './cursorPhase'
import type { CursorEvent, CursorState, FastPhase } from './cursorPhase'

type Timed = CursorEvent | [CursorEvent, number]

function run(events: Timed[], from: CursorState = IDLE_CURSOR): CursorState {
  let now = 0
  return events.reduce((state, item) => {
    const [event, at] = Array.isArray(item) ? item : [item, now]
    now = at
    return reduceCursor(state, event, now)
  }, from)
}

const clip = (key: string, durationMs = 2000): CursorEvent => ({
  type: 'clipStart',
  key,
  durationMs,
})
const end = (key: string): CursorEvent => ({ type: 'clipEnd', key })
const e = (type: Exclude<CursorEvent['type'], 'clipStart' | 'clipEnd'>) => ({ type }) as CursorEvent

const TRANSITIONS: [string, Timed[], FastPhase][] = [
  ['starts idle', [], 'idle'],
  ['listens while the mic is open', [e('micStart')], 'listening'],
  ['goes back when the mic closes with no task', [e('micStart'), e('micStop')], 'idle'],
  ['thinks once the words are sent', [e('micStart'), e('micStop'), e('taskStart')], 'thinking'],
  ['speaks when a clip really starts', [e('taskStart'), clip('0:0')], 'speaking'],
  [
    'stays thinking when a say arrives but no clip plays',
    [e('taskStart'), e('roundStart')],
    'thinking',
  ],
  ['acts while a step runs', [e('taskStart'), e('stepStart')], 'acting'],
  [
    'speaks over a step, then acts when the clip ends',
    [e('taskStart'), clip('0:0'), e('stepStart'), end('0:0')],
    'acting',
  ],
  [
    'ignores the end of an older clip',
    [e('taskStart'), clip('0:0'), clip('0:1'), end('0:0')],
    'speaking',
  ],
  [
    'thinks again at the next round',
    [e('taskStart'), clip('0:0'), end('0:0'), e('roundStart')],
    'thinking',
  ],
  [
    'waits for the user under a walkthrough ring',
    [e('taskStart'), e('targetShown')],
    'waitingForUser',
  ],
  [
    'moves on when the ring is clicked',
    [e('taskStart'), e('targetShown'), e('targetCleared'), e('roundStart')],
    'thinking',
  ],
  ['waits when the task is open for an answer', [e('taskStart'), e('waiting')], 'waitingForUser'],
  [
    'finishes the last line after the task ends',
    [e('taskStart'), clip('0:0'), e('taskEnd')],
    'speaking',
  ],
  [
    'is idle once that last line ends',
    [e('taskStart'), clip('0:0'), e('taskEnd'), end('0:0')],
    'idle',
  ],
]

const EXITS: [string, Timed[], FastPhase][] = [
  [
    'interrupt mid clip by hush',
    [e('taskStart'), clip('0:0'), e('stepStart'), e('hush')],
    'waitingForUser',
  ],
  [
    'hush then the user talks',
    [e('taskStart'), clip('0:0'), e('hush'), e('micStart')],
    'listening',
  ],
  [
    'round abort by steer',
    [e('taskStart'), clip('0:0'), e('micStart'), e('micStop'), e('taskStart')],
    'thinking',
  ],
  ['takeover during a step', [e('taskStart'), e('stepStart'), e('takeover')], 'paused'],
  [
    'takeover line, then paused again',
    [e('taskStart'), e('takeover'), clip('t'), end('t')],
    'paused',
  ],
  ['Escape while waiting', [e('taskStart'), e('targetShown'), e('abort')], 'idle'],
  ['Escape line plays, then idle', [e('taskStart'), e('abort'), clip('s'), end('s')], 'idle'],
  ['error or handoff end the task', [e('taskStart'), e('stepStart'), e('taskEnd')], 'idle'],
  [
    'tab hidden drops the clip and steps',
    [e('taskStart'), clip('0:0'), e('stepStart'), e('hidden')],
    'acting',
  ],
  [
    'walkthrough miss ends quietly',
    [e('taskStart'), e('targetShown'), e('targetCleared'), e('taskEnd')],
    'idle',
  ],
]

describe('reduceCursor', () => {
  it.each(TRANSITIONS)('%s', (_name, events, phase) => {
    expect(phaseOf(run(events))).toBe(phase)
  })

  it.each(EXITS)('exit: %s', (_name, events, phase) => {
    expect(phaseOf(run(events))).toBe(phase)
  })
})

describe('watchdogs', () => {
  it('stops speaking once the clip should be over, even with no end event', () => {
    const started = run([e('taskStart'), [clip('0:0', 2000), 100]])
    const tick = (at: number) => phaseOf(reduceCursor(started, e('tick'), at))
    expect(tick(100 + 2000 + CLIP_GRACE_MS)).toBe('speaking')
    expect(tick(100 + 2000 + CLIP_GRACE_MS + 1)).toBe('acting')
  })

  it('gives up thinking after a long silence, but not after a recent event', () => {
    const thinking = run([[e('taskStart'), 1000]])
    expect(phaseOf(reduceCursor(thinking, e('tick'), 1000 + THINKING_LIMIT_MS))).toBe('thinking')
    expect(phaseOf(reduceCursor(thinking, e('tick'), 1001 + THINKING_LIMIT_MS))).toBe('idle')
  })

  it('audio that never arrives leaves Bui thinking until the watchdog', () => {
    const state = run([
      [e('taskStart'), 0],
      [e('roundStart'), 10],
    ])
    expect(phaseOf(reduceCursor(state, e('tick'), 10 + THINKING_LIMIT_MS + 1))).toBe('idle')
  })
})

describe('cursorLook', () => {
  it('maps each phase to one cursor look, never the research look', () => {
    const looks = [
      [IDLE_CURSOR, null],
      [run([e('micStart')]), 'listening'],
      [run([e('taskStart')]), 'processing'],
      [run([e('taskStart'), clip('a')]), 'speaking'],
      [run([e('taskStart'), e('stepStart')]), 'pointer'],
      [run([e('taskStart'), e('waiting')]), 'pointer'],
      [run([e('taskStart'), e('takeover')]), 'pointer'],
    ] as const
    for (const [state, look] of looks) expect(cursorLook(state)).toBe(look)
  })
})

describe('createFastCursor', () => {
  it('reports the look only when it changes', () => {
    const looks: (string | null)[] = []
    const cursor = createFastCursor(
      (look) => looks.push(look),
      () => 0,
    )
    cursor.send(e('taskStart'))
    cursor.send(e('roundStart'))
    cursor.send(clip('0:0'))
    cursor.send(end('0:0'))
    cursor.send(e('taskEnd'))
    expect(looks).toEqual(['processing', 'speaking', 'pointer', null])
  })
})
