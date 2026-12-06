import { describe, expect, it } from 'vitest'

import type { ActStep } from '@/types/api/models.generated'

import { REF_NOT_FOUND } from './doneLog'
import { drawMark, hasDrawnMarks } from './drawMarks'

const draw = (fields: Partial<ActStep>): ActStep => ({ index: 0, kind: 'draw', ...fields })

describe('drawMark', () => {
  it('refuses a mark it does not know', async () => {
    expect(await drawMark(draw({ text: 'star', ref: '#1' }), undefined)).toBe('unknown mark')
  })

  it('reports a ref that is not on the page and draws nothing', async () => {
    expect(await drawMark(draw({ text: 'box', ref: '#999' }), undefined)).toBe(REF_NOT_FOUND)
    expect(hasDrawnMarks()).toBe(false)
  })
})
