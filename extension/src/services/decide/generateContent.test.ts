import { describe, expect, it } from 'vitest'

import { looksLikeConfusedReply } from './generateContent'

const code = 'function twoSum(nums, target) {\n  const seen = new Map()\n'.repeat(10)

describe('looksLikeConfusedReply', () => {
  it('keeps long text for a field that holds many lines', () => {
    expect(looksLikeConfusedReply(code, 'textarea')).toBe(false)
    expect(looksLikeConfusedReply(code, 'contenteditable')).toBe(false)
  })

  it('still refuses a long value for a single line field', () => {
    expect(looksLikeConfusedReply(code, 'text')).toBe(true)
    expect(looksLikeConfusedReply(code)).toBe(true)
  })

  it('refuses an explanation instead of a value in any field', () => {
    expect(looksLikeConfusedReply("I can't see the field on this page", 'textarea')).toBe(true)
  })
})
