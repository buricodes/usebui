import type { BackendError } from '@/lib/backendError'
import type { SpokenActivity } from '@/types/api/models.generated'
import { hideBuiForCapture } from '@/browser/dom/captureScreen'
import type { CursorMode } from '@/cursor/Cursor'
import { showBubble } from '@/lib/cursorBubble'
import { beginPace } from '@/lib/pace'
import { createFastCursor, cursorEventFor } from '@/execution/fast/cursorPhase'
import type { FastCursor } from '@/execution/fast/cursorPhase'
import { createDispatchWindows } from '@/execution/fast/takeover'
import { clearTargetRing } from '@/execution/fast/targetRing'
import type { Point } from '@/lib/geometry'
import type { ActionHandlers } from '@/browser/actions/actionHandlers'
import { captureForAct } from '@/execution/fast/actCapture'
import { clearDrawnMarks } from '@/execution/fast/drawMarks'
import { needsRealInput } from '@/execution/fast/stepPlan'
import { runTabStep } from '@/execution/fast/tabStep'
import { pointAtRefs } from '@/hooks/conversation/pointing'
import type {
  ActCapture,
  ActCaptureRequest,
  ActEventMessage,
  ActPhase,
  ActStepRequest,
} from '@/services/act/protocol'

import { createUserInputWatch } from './fastInput'

export type FastModeDeps = {
  actions: () => ActionHandlers
  trace: (points: Point[], durationMs: number) => void
  startTask: (transcript: string, activity?: SpokenActivity) => Promise<boolean>
  abortTask: () => void
  pauseTask: (reason: 'hush' | 'takeover') => void
  targetClicked: (hit: boolean) => void
  onLook: (look: CursorMode | null) => void
  onStarted: () => void
  onHandoff: (transcript: string, kind?: string) => void
  onFailed: (error: BackendError) => void
}

const CAPTION_HOLD_MS = 400
const HIDE_LIMIT_MS = 600

function captureHider() {
  let restoreBui = () => {}
  return {
    async hide(): Promise<boolean> {
      restoreBui()
      const show = await hideBuiForCapture()
      const timer = setTimeout(show, HIDE_LIMIT_MS)
      restoreBui = () => {
        clearTimeout(timer)
        show()
        restoreBui = () => {}
      }
      return true
    },
    show: () => restoreBui(),
  }
}

function runPageStep(message: ActStepRequest, deps: FastModeDeps): Promise<string> {
  return runTabStep(message.step, {
    actions: deps.actions(),
    trace: deps.trace,
    pointAt: (ref) => pointAtRefs([ref], deps.trace),
    trusted: message.trusted,
    shot: message.shot,
    guardSends: message.quiet === true,
  })
}

async function trackedStep(message: ActStepRequest, deps: FastModeDeps, cursor: FastCursor) {
  cursor.send({ type: 'stepStart' })
  const endPace = message.quiet ? beginPace(true) : () => {}
  try {
    const result = await runPageStep(message, deps)
    if (message.step.kind === 'target' && result.startsWith('ok')) {
      cursor.send({ type: 'targetShown' })
    }
    return result
  } finally {
    endPace()
    cursor.send({ type: 'stepEnd' })
  }
}

function endTask(message: ActEventMessage & { event: 'ended' }, deps: FastModeDeps) {
  if (message.ending === 'handoff') deps.onHandoff(message.transcript, message.handoff)
  if (message.ending === 'failed' && message.error) deps.onFailed(message.error)
}

function hushTask(cursor: FastCursor, deps: FastModeDeps) {
  cursor.send({ type: 'hush' })
  deps.pauseTask('hush')
}

function showCaption(text: string, seconds: number) {
  showBubble(text, seconds * 1000 + CAPTION_HOLD_MS)
}

type WatchState = {
  running: () => boolean
  handsOn: () => boolean
  dispatching: () => boolean
  stopRunning: () => void
}

function watchUser(deps: FastModeDeps, cursor: FastCursor, state: WatchState) {
  return createUserInputWatch({
    running: state.running,
    handsOn: state.handsOn,
    dispatching: state.dispatching,
    takeOver: () => {
      state.stopRunning()
      cursor.send({ type: 'takeover' })
      deps.pauseTask('takeover')
    },
    targetClicked: (hit) => {
      cursor.send({ type: 'targetCleared' })
      deps.targetClicked(hit)
    },
  })
}

export function createFastMode(deps: FastModeDeps) {
  let active = false
  let phase: ActPhase = 'waiting'
  let handsOn = false
  const hider = captureHider()
  const windows = createDispatchWindows(() => performance.now())
  const cursor = createFastCursor(deps.onLook, () => performance.now())
  const onInput = watchUser(deps, cursor, {
    running: () => active && phase === 'running',
    handsOn: () => handsOn,
    dispatching: windows.isBuiDispatching,
    stopRunning: () => (phase = 'waiting'),
  })

  function abort() {
    active = false
    clearDrawnMarks()
    cursor.send({ type: 'abort' })
    deps.abortTask()
  }

  async function start(transcript: string, activity?: SpokenActivity): Promise<boolean> {
    clearDrawnMarks()
    handsOn = false
    active = true
    phase = 'running'
    cursor.send({ type: 'taskStart' })
    const started = await deps.startTask(transcript, activity)
    deps.onStarted()
    if (!started) {
      active = false
      cursor.send({ type: 'taskEnd' })
    }
    return started
  }

  function handle(message: ActEventMessage) {
    if (message.event === 'caption') return showCaption(message.text, message.seconds)
    if (message.event === 'phase') phase = message.phase
    const event = cursorEventFor(message)
    if (event) cursor.send(event)
    if (message.event === 'clear-target' || message.event === 'ended') clearTargetRing()
    if (message.event !== 'ended') return
    active = false
    endTask(message, deps)
  }

  return {
    start,
    abort,
    hush: () => active && hushTask(cursor, deps),
    onInput,
    onVoice: (listening: boolean) => cursor.send({ type: listening ? 'micStart' : 'micStop' }),
    onHidden: () => cursor.send({ type: 'hidden' }),
    tick: () => cursor.send({ type: 'tick' }),
    look: cursor.look,
    runStep: (message: ActStepRequest): Promise<string> => {
      active = true
      phase = 'running'
      handsOn ||= needsRealInput(message.step.kind)
      windows.begin()
      return trackedStep(message, deps, cursor).finally(windows.end)
    },
    capture: (message: ActCaptureRequest): Promise<ActCapture> => {
      active = true
      phase = 'running'
      return captureForAct(message.previousUrl, message.settle, message.awaitChange)
    },
    handle,
    onKey: (event: KeyboardEvent) => {
      if (event.key === 'Escape' && active && !windows.isBuiDispatching()) abort()
    },
    hide: hider.hide,
    show: hider.show,
  }
}

export type FastMode = ReturnType<typeof createFastMode>
