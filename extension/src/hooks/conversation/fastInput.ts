import { isBuiElement } from '@/browser/dom'
import { hitsTarget, isUsersInput } from '@/execution/fast/takeover'
import { clearTargetRing, targetRingBox } from '@/execution/fast/targetRing'

type UserInputDeps = {
  running: () => boolean
  handsOn: () => boolean
  dispatching: () => boolean
  takeOver: () => void
  targetClicked: (hit: boolean) => void
}

function answerTarget(event: Event, deps: UserInputDeps): boolean {
  const box = targetRingBox()
  if (!box || !(event instanceof PointerEvent)) return false
  clearTargetRing()
  deps.targetClicked(hitsTarget(box, { x: event.clientX, y: event.clientY }))
  return true
}

function onBuiUi(event: Event): boolean {
  return event.target instanceof Element && isBuiElement(event.target)
}

export function createUserInputWatch(deps: UserInputDeps) {
  return (event: Event) => {
    if (!event.isTrusted || deps.dispatching() || onBuiUi(event)) return
    if (event.type === 'pointerdown' && answerTarget(event, deps)) return
    if (!deps.handsOn()) return
    const key = event instanceof KeyboardEvent ? event.key : undefined
    if (deps.running() && isUsersInput({ type: event.type, isTrusted: true, key }, false)) {
      deps.takeOver()
    }
  }
}

export const WATCHED_INPUT = ['pointerdown', 'keydown'] as const
