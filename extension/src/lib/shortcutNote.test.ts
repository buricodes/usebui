import { describe, expect, it } from 'vitest'

import { shortcutNoteText } from './shortcutNote'

describe('shortcutNoteText', () => {
  it('writes the keys for the device with what they do', () => {
    expect(shortcutNoteText(['talk'], 'mac')).toBe('Cmd + Ctrl\npress both to talk')
    expect(shortcutNoteText(['talk'], 'windows')).toBe('Win + Ctrl\npress both to talk')
  })

  it('gives both talk keys when the device is unknown', () => {
    expect(shortcutNoteText(['talk'], undefined)).toBe(
      'Cmd + Ctrl  or  Win + Ctrl\npress both to talk',
    )
  })

  it('puts several shortcuts one under another', () => {
    expect(shortcutNoteText(['panel', 'close'], 'linux')).toBe(
      'Space, Space\ntap twice for the panel\n\nEsc\ncloses the panel or drawings',
    )
  })
})
