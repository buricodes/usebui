export type TrustedKey = { key: string; code: string; keyCode: number; text?: string }

type Modifier = 'Alt' | 'Control' | 'Meta' | 'Shift'

export type KeyCombo = { key: TrustedKey; modifiers: Modifier[]; mask: number }

export const MODIFIER_BITS: Record<Modifier, number> = { Alt: 1, Control: 2, Meta: 4, Shift: 8 }

export const MODIFIER_KEYS: Record<Modifier, TrustedKey> = {
  Alt: { key: 'Alt', code: 'AltLeft', keyCode: 18 },
  Control: { key: 'Control', code: 'ControlLeft', keyCode: 17 },
  Meta: { key: 'Meta', code: 'MetaLeft', keyCode: 91 },
  Shift: { key: 'Shift', code: 'ShiftLeft', keyCode: 16 },
}

const NAMED_KEYS: TrustedKey[] = [
  { key: 'Enter', code: 'Enter', keyCode: 13, text: '\r' },
  { key: 'Escape', code: 'Escape', keyCode: 27 },
  { key: 'Tab', code: 'Tab', keyCode: 9 },
  { key: 'Backspace', code: 'Backspace', keyCode: 8 },
  { key: 'Delete', code: 'Delete', keyCode: 46 },
  { key: ' ', code: 'Space', keyCode: 32, text: ' ' },
  { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  { key: 'Home', code: 'Home', keyCode: 36 },
  { key: 'End', code: 'End', keyCode: 35 },
  { key: 'PageUp', code: 'PageUp', keyCode: 33 },
  { key: 'PageDown', code: 'PageDown', keyCode: 34 },
]

const LETTERS: TrustedKey[] = Array.from({ length: 26 }, (_, index) => {
  const letter = String.fromCharCode(97 + index)
  return { key: letter, code: `Key${letter.toUpperCase()}`, keyCode: 65 + index, text: letter }
})

const DIGITS: TrustedKey[] = Array.from({ length: 10 }, (_, digit) => ({
  key: String(digit),
  code: `Digit${digit}`,
  keyCode: 48 + digit,
  text: String(digit),
}))

const F_KEYS: TrustedKey[] = Array.from({ length: 12 }, (_, index) => ({
  key: `F${index + 1}`,
  code: `F${index + 1}`,
  keyCode: 112 + index,
}))

const PUNCTUATION: TrustedKey[] = [
  ['-', 'Minus', 189],
  ['=', 'Equal', 187],
  ['+', 'Equal', 187],
  [',', 'Comma', 188],
  ['.', 'Period', 190],
  ['/', 'Slash', 191],
  [';', 'Semicolon', 186],
  ["'", 'Quote', 222],
  ['[', 'BracketLeft', 219],
  [']', 'BracketRight', 221],
  ['\\', 'Backslash', 220],
  ['`', 'Backquote', 192],
].map(([key, code, keyCode]) => ({
  key: String(key),
  code: String(code),
  keyCode: Number(keyCode),
  text: String(key),
}))

const KEYS = [...NAMED_KEYS, ...LETTERS, ...DIGITS, ...F_KEYS, ...PUNCTUATION]

const ALIASES: Record<string, string> = {
  return: 'Enter',
  esc: 'Escape',
  space: ' ',
  spacebar: ' ',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  del: 'Delete',
}

const MODIFIER_ALIASES: Record<string, Modifier> = {
  alt: 'Alt',
  option: 'Alt',
  control: 'Control',
  ctrl: 'Control',
  meta: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  shift: 'Shift',
}

function canonical(name: string): string {
  const lower = name.toLowerCase()
  return ALIASES[lower] ?? KEYS.find((known) => known.key.toLowerCase() === lower)?.key ?? name
}

export function trustedKey(name: string): TrustedKey | null {
  const trimmed = name === ' ' ? name : name.trim()
  if (!trimmed) return null
  if (trimmed === ' ') return KEYS.find((known) => known.key === ' ') ?? null
  const key = canonical(trimmed)
  return KEYS.find((known) => known.key === key) ?? null
}

function splitCombo(text: string): { modifierNames: string[]; keyName: string } {
  const trimmed = text.trim()
  if (trimmed === '+') return { modifierNames: [], keyName: '+' }
  const plusKey = trimmed.endsWith('++')
  const parts = (plusKey ? trimmed.slice(0, -2) : trimmed).split('+').map((part) => part.trim())
  const keyName = plusKey ? '+' : (parts.pop() ?? '')
  return { modifierNames: parts.filter((part) => part !== ''), keyName }
}

export function parseCombo(text: string): KeyCombo | null {
  const { modifierNames, keyName } = splitCombo(text)
  const modifiers: Modifier[] = []
  for (const name of modifierNames) {
    const modifier = MODIFIER_ALIASES[name.toLowerCase()]
    if (!modifier) return null
    if (!modifiers.includes(modifier)) modifiers.push(modifier)
  }
  const key = trustedKey(keyName)
  if (!key) return null
  const mask = modifiers.reduce((bits, modifier) => bits | MODIFIER_BITS[modifier], 0)
  return { key, modifiers, mask }
}

export function typesText(combo: KeyCombo): string | undefined {
  if (combo.mask & (MODIFIER_BITS.Alt | MODIFIER_BITS.Control | MODIFIER_BITS.Meta))
    return undefined
  const text = combo.key.text
  return text && combo.modifiers.includes('Shift') ? text.toUpperCase() : text
}
