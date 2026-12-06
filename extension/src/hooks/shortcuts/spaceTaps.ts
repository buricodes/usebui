export const HOLD_MS = 250
export const DOUBLE_TAP_MS = 320

type SpaceDown = { kind: 'repeat' } | { kind: 'press' } | { kind: 'double'; scrollBack: number }
type SpaceUp = 'none' | 'tap' | 'hold'

export function spaceTaps() {
  let pressedAt: number | null = null
  let pressScroll = 0
  let lastTap: { endedAt: number; scrollBefore: number } | null = null

  return {
    down(now: number, scrollY: number): SpaceDown {
      if (pressedAt !== null) return { kind: 'repeat' }
      if (lastTap && now - lastTap.endedAt <= DOUBLE_TAP_MS) {
        const scrollBack = lastTap.scrollBefore
        lastTap = null
        return { kind: 'double', scrollBack }
      }
      pressedAt = now
      pressScroll = scrollY
      return { kind: 'press' }
    },
    up(now: number): SpaceUp {
      if (pressedAt === null) return 'none'
      const heldFor = now - pressedAt
      pressedAt = null
      lastTap = heldFor < HOLD_MS ? { endedAt: now, scrollBefore: pressScroll } : null
      return heldFor < HOLD_MS ? 'tap' : 'hold'
    },
    reset() {
      pressedAt = null
      lastTap = null
    },
  }
}
