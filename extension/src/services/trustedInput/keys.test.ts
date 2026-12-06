import { describe, expect, it } from 'vitest'

import { parseCombo, trustedKey, typesText } from './keys'

describe('trustedKey', () => {
  it('finds keys by name, case and common aliases', () => {
    expect(trustedKey('Enter')?.keyCode).toBe(13)
    expect(trustedKey('escape')?.key).toBe('Escape')
    expect(trustedKey('down')?.key).toBe('ArrowDown')
    expect(trustedKey(' Space ')?.code).toBe('Space')
    expect(trustedKey('a')?.code).toBe('KeyA')
    expect(trustedKey('7')?.code).toBe('Digit7')
    expect(trustedKey('F5')?.keyCode).toBe(116)
  })

  it('knows nothing of other keys', () => {
    expect(trustedKey('F13')).toBeNull()
    expect(trustedKey('')).toBeNull()
  })
})

describe('parseCombo', () => {
  it('reads modifiers into the CDP bitmask', () => {
    expect(parseCombo('Meta+a')).toMatchObject({
      modifiers: ['Meta'],
      mask: 4,
      key: { code: 'KeyA' },
    })
    expect(parseCombo('Shift+Tab')).toMatchObject({ modifiers: ['Shift'], mask: 8 })
    expect(parseCombo('Control+Shift+K')).toMatchObject({ mask: 10, key: { key: 'k' } })
    expect(parseCombo('Enter')).toMatchObject({ modifiers: [], mask: 0 })
    expect(parseCombo('ctrl+alt+Delete')?.mask).toBe(3)
  })

  it('reads the server form: uppercase letters are plain letter keys', () => {
    const combo = parseCombo('Meta+A')!
    expect(combo.key).toMatchObject({ key: 'a', code: 'KeyA' })
    expect(typesText(parseCombo('A')!)).toBe('a')
    expect(parseCombo('Meta+Shift+K')).toMatchObject({ mask: 12, key: { code: 'KeyK' } })
    expect(parseCombo('Space')?.key.code).toBe('Space')
  })

  it('reads punctuation, including a plus key', () => {
    expect(parseCombo('Control++')).toMatchObject({ mask: 2, key: { key: '+', code: 'Equal' } })
    expect(parseCombo('+')?.key.key).toBe('+')
    expect(parseCombo('Meta+,')?.key.code).toBe('Comma')
  })

  it('refuses unknown modifiers or keys', () => {
    expect(parseCombo('Hyper+a')).toBeNull()
    expect(parseCombo('Meta+')).toBeNull()
  })

  it('types text only for plain or shifted keys', () => {
    expect(typesText(parseCombo('a')!)).toBe('a')
    expect(typesText(parseCombo('Shift+a')!)).toBe('A')
    expect(typesText(parseCombo('Meta+a')!)).toBeUndefined()
    expect(typesText(parseCombo('Enter')!)).toBe('\r')
  })
})
