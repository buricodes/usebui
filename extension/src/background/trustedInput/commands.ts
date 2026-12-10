import { dragPath } from '@/execution/fast/coords'
import { MODIFIER_BITS, MODIFIER_KEYS, parseCombo, typesText } from '@/services/trustedInput/keys'
import type { KeyCombo, TrustedKey } from '@/services/trustedInput/keys'
import type { MouseButton, ScreenPoint, TrustedStep } from '@/services/trustedInput/protocol'

export type DebuggerCommand = { method: string; params: Record<string, unknown> }

export const WAIT_METHOD = 'bui.wait'

const META_MODIFIER = 4
const CONTROL_MODIFIER = 2
const DRAG_STEPS = 12
const DROP_STEPS = 15
const DROP_MS = 300
const BUTTON_BITS: Record<MouseButton, number> = { left: 1, right: 2 }
const MAC_EDITING: Record<string, string> = {
  a: 'selectAll',
  c: 'copy',
  x: 'cut',
  v: 'paste',
  z: 'undo',
}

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

type MouseExtra = { button?: MouseButton; clickCount?: number }

function mouse(
  type: string,
  point: ScreenPoint,
  buttons: number,
  extra: MouseExtra = {},
): DebuggerCommand {
  const { button = 'left', clickCount = 1 } = extra
  return {
    method: 'Input.dispatchMouseEvent',
    params: { type, x: point.x, y: point.y, button, buttons, clickCount },
  }
}

function wheel(point: ScreenPoint, dy: number): DebuggerCommand {
  return {
    method: 'Input.dispatchMouseEvent',
    params: { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0, deltaY: dy },
  }
}

function pause(ms: number): DebuggerCommand {
  return { method: WAIT_METHOD, params: { ms } }
}

function drag(from: ScreenPoint, to: ScreenPoint): DebuggerCommand[] {
  const moves = dragPath(from, to, DRAG_STEPS).map((point) => mouse('mouseMoved', point, 1))
  return [
    mouse('mouseMoved', from, 0),
    mouse('mousePressed', from, 1),
    ...moves,
    mouse('mouseReleased', to, 0),
  ]
}

function click(point: ScreenPoint, count = 1, button: MouseButton = 'left'): DebuggerCommand[] {
  const presses = Array.from({ length: Math.max(1, count) }, (_, index) => {
    const extra = { button, clickCount: index + 1 }
    return [
      mouse('mousePressed', point, BUTTON_BITS[button], extra),
      mouse('mouseReleased', point, 0, extra),
    ]
  })
  return [mouse('mouseMoved', point, 0), ...presses.flat()]
}

function keyEvent(type: string, key: TrustedKey, modifiers: number, extra = {}): DebuggerCommand {
  const params = {
    type,
    key: key.key,
    code: key.code,
    windowsVirtualKeyCode: key.keyCode,
    nativeVirtualKeyCode: key.keyCode,
    modifiers,
    ...extra,
  }
  return { method: 'Input.dispatchKeyEvent', params }
}

function editingCommands(combo: KeyCombo, mac: boolean): { commands?: string[] } {
  if (!mac || !(combo.mask & MODIFIER_BITS.Meta)) return {}
  const shifted = combo.modifiers.includes('Shift')
  const command = shifted && combo.key.key === 'z' ? 'redo' : MAC_EDITING[combo.key.key]
  return command ? { commands: [command] } : {}
}

function comboDown(combo: KeyCombo, mac: boolean): DebuggerCommand {
  const text = typesText(combo)
  const extra = { ...editingCommands(combo, mac), ...(text ? { text, unmodifiedText: text } : {}) }
  return keyEvent(text ? 'keyDown' : 'rawKeyDown', combo.key, combo.mask, extra)
}

function key(name: string, mac: boolean): DebuggerCommand[] {
  const combo = parseCombo(name)
  if (!combo) return []
  let held = 0
  const downs = combo.modifiers.map((modifier) => {
    held |= MODIFIER_BITS[modifier]
    return keyEvent('rawKeyDown', MODIFIER_KEYS[modifier], held)
  })
  const ups = [...combo.modifiers].reverse().map((modifier) => {
    held &= ~MODIFIER_BITS[modifier]
    return keyEvent('keyUp', MODIFIER_KEYS[modifier], held)
  })
  return [...downs, comboDown(combo, mac), keyEvent('keyUp', combo.key, combo.mask), ...ups]
}

export function dragStart(from: ScreenPoint): DebuggerCommand[] {
  return [mouse('mouseMoved', from, 0), mouse('mousePressed', from, 1)]
}

export function dragMoves(from: ScreenPoint, to: ScreenPoint): DebuggerCommand[] {
  const gap = Math.round(DROP_MS / DROP_STEPS)
  return dragPath(from, to, DROP_STEPS).flatMap((point) => [
    pause(gap),
    mouse('mouseMoved', point, 1),
  ])
}

export function dropAt(to: ScreenPoint, data: unknown): DebuggerCommand[] {
  return ['dragEnter', 'dragOver', 'drop'].map((type) => ({
    method: 'Input.dispatchDragEvent',
    params: { type, x: to.x, y: to.y, data, modifiers: 0 },
  }))
}

export function release(to: ScreenPoint): DebuggerCommand {
  return mouse('mouseReleased', to, 0)
}

export type PlainStep = Exclude<TrustedStep, { kind: 'dragDrop' }>

export function debuggerCommands(step: PlainStep, mac: boolean): DebuggerCommand[] {
  switch (step.kind) {
    case 'selectAll':
      return selectAll(mac)
    case 'insertText':
      return [{ method: 'Input.insertText', params: { text: step.text } }]
    case 'drag':
      return drag(step.from, step.to)
    case 'click':
      return click(step.point, step.count, step.button)
    case 'move':
      return [mouse('mouseMoved', step.point, 0)]
    case 'wheel':
      return [wheel(step.point, step.dy)]
    case 'key':
      return key(step.key, mac)
  }
}
