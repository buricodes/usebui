export const OPEN_MS = 90_000
export const TARGET_LIMIT = 12
export const TARGET_CLICKED = '(the user clicked the target)'

export type Wake = { kind: 'steer'; words: string } | { kind: 'hit' } | { kind: 'miss' }

export type Pause = 'hush' | 'takeover'

type OpenMove = { steer: string } | 'end'

const SAID_QUESTION = /^said ".*\?(…)?"$/

export function asksUser(roundLog: string[]): boolean {
  const said = roundLog.filter((line) => line.startsWith('said "'))
  return SAID_QUESTION.test(said.at(-1) ?? '')
}

export function waitsForUser(awaitingTarget: boolean, roundLog: string[]): boolean {
  return awaitingTarget || asksUser(roundLog)
}

export function openMove(wake: Wake | null): OpenMove {
  if (!wake || wake.kind === 'miss') return 'end'
  return { steer: wake.kind === 'hit' ? TARGET_CLICKED : wake.words }
}

type StartRoute = 'steer' | 'new'

export function routeStart(hasLiveTask: boolean, words: string): StartRoute {
  return hasLiveTask && words.trim() !== '' ? 'steer' : 'new'
}

export function joinSteers(earlier: string | undefined, words: string): string {
  return earlier ? `${earlier}\n${words}` : words
}
