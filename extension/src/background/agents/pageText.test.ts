import { describe, expect, it } from 'vitest'

import type { BrowserContext } from '@/types/api/models.generated'

import { pageHas } from './pageText'

describe('pageHas', () => {
  it('ignores what was typed into a field', () => {
    const context = {
      title: 'Lief',
      url: 'https://lief.test/',
      tree: {
        role: 'root',
        children: [{ role: 'searchbox', name: 'Go to', value: 'Category Manager' }],
      },
      focusedElement: { tag: 'input', label: 'Go to', value: 'Category Manager' },
    } as unknown as BrowserContext
    expect(pageHas(context, 'category manager')).toBe(false)
    expect(pageHas(context, 'go to')).toBe(true)
  })
})
