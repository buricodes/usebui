import type { BrowserContext } from '@/types/api/models.generated'

const TYPED_KEYS = new Set(['value', 'focusedElement', 'selection'])

export function pageHas(context: BrowserContext, text: string): boolean {
  const shown = JSON.stringify(context, (key, value: unknown) =>
    TYPED_KEYS.has(key) ? undefined : value,
  )
  return shown.toLowerCase().includes(text.toLowerCase())
}
