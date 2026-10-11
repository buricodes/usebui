import { useSyncExternalStore } from 'react'

import { deviceOf } from '@/lib/device'
import type { Device, Shortcut } from '@/types/api/models.generated'

export type ShortcutNote = { id: string; text: string }

const TALK_KEYS: Record<Device, string> = {
  mac: 'Cmd + Ctrl',
  windows: 'Win + Ctrl',
  linux: 'Super + Ctrl',
  chromeos: 'Search + Ctrl',
}

const CAPTIONS: Record<Shortcut, string> = {
  talk: 'press both to talk',
  point: 'hold it, then point or circle',
  panel: 'tap twice for the panel',
  close: 'closes the panel or drawings',
}

function keysFor(shortcut: Shortcut, device: Device | undefined): string {
  switch (shortcut) {
    case 'talk':
      return device ? TALK_KEYS[device] : `${TALK_KEYS.mac}  or  ${TALK_KEYS.windows}`
    case 'point':
      return 'Shift'
    case 'panel':
      return 'Space, Space'
    case 'close':
      return 'Esc'
  }
}

export function shortcutNoteText(shortcuts: Shortcut[], device: Device | undefined): string {
  return shortcuts
    .map((shortcut) => `${keysFor(shortcut, device)}\n${CAPTIONS[shortcut]}`)
    .join('\n\n')
}

let current: ShortcutNote | null = null
const listeners = new Set<() => void>()

function publish(next: ShortcutNote | null) {
  current = next
  listeners.forEach((listener) => listener())
}

export function showShortcutNote(shortcuts: Shortcut[]) {
  if (shortcuts.length === 0) return
  publish({
    id: crypto.randomUUID(),
    text: shortcutNoteText(shortcuts, deviceOf(navigator.userAgent)),
  })
}

export function dismissShortcutNote(id: string) {
  if (current?.id === id) publish(null)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useShortcutNote(): ShortcutNote | null {
  return useSyncExternalStore(subscribe, () => current)
}
