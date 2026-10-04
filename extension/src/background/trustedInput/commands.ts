import type { ScreenPoint, TrustedStep } from '@/services/trustedInput/protocol'

export type DebuggerCommand = { method: string; params: Record<string, unknown> }

const META_MODIFIER = 4
const CONTROL_MODIFIER = 2
const DRAG_STEPS = 12

function selectAll(mac: boolean): DebuggerCommand[] {
  const key = {
    key: 'a',
    code: 'KeyA',
    windowsVirtualKeyCode: 65,
    modifiers: mac ? META_MODIFIER : CONTROL_MODIFIER,
    commands: ['selectAll'],
  }
  return [
    { method: 'Input.dispatchKeyEvent', params: { type: 'rawKeyDown', ...key } },
    { method: 'Input.dispatchKeyEvent', params: { type: 'keyUp', ...key } },
  ]
}

function mouse(type: string, point: ScreenPoint, buttons: number): DebuggerCommand {
  return {
    method: 'Input.dispatchMouseEvent',
    params: { type, x: point.x, y: point.y, button: 'left', buttons, clickCount: 1 },
  }
}

function drag(from: ScreenPoint, to: ScreenPoint): DebuggerCommand[] {
  const moves = Array.from({ length: DRAG_STEPS }, (_, index) => {
    const share = (index + 1) / DRAG_STEPS
    const point = { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share }
    return mouse('mouseMoved', point, 1)
  })
  return [
    mouse('mouseMoved', from, 0),
    mouse('mousePressed', from, 1),
    ...moves,
    mouse('mouseReleased', to, 0),
  ]
}

export function debuggerCommands(step: TrustedStep, mac: boolean): DebuggerCommand[] {
  switch (step.kind) {
    case 'selectAll':
      return selectAll(mac)
    case 'insertText':
      return [{ method: 'Input.insertText', params: { text: step.text } }]
    case 'drag':
      return drag(step.from, step.to)
  }
}
