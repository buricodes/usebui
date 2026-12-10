import type { TrustedStep } from './protocol'

const FIELD_KEYS: Record<string, string> = { '\t': 'Tab', '\n': 'Enter' }

export function movesBetweenFields(text: string): boolean {
  return /[\t\n]/.test(text)
}

export function typingSteps(text: string): TrustedStep[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/([\t\n])/)
    .filter(Boolean)
    .map((part) => {
      const key = FIELD_KEYS[part]
      return key ? { kind: 'key', key } : { kind: 'insertText', text: part }
    })
}
