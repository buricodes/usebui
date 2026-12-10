import { describe, expect, it } from 'vitest'

import { movesBetweenFields, typingSteps } from './typing'

describe('typingSteps', () => {
  it('types plain text in one go', () => {
    expect(typingSteps('Sony WH-1000XM6')).toEqual([
      { kind: 'insertText', text: 'Sony WH-1000XM6' },
    ])
  })

  it('presses Tab between cells and Enter at the end of a row, like a person typing', () => {
    expect(typingSteps('Model\tPrice\r\nSony\t£249')).toEqual([
      { kind: 'insertText', text: 'Model' },
      { kind: 'key', key: 'Tab' },
      { kind: 'insertText', text: 'Price' },
      { kind: 'key', key: 'Enter' },
      { kind: 'insertText', text: 'Sony' },
      { kind: 'key', key: 'Tab' },
      { kind: 'insertText', text: '£249' },
    ])
  })

  it('knows when typing moves between fields', () => {
    expect(movesBetweenFields('a\tb')).toBe(true)
    expect(movesBetweenFields('one line')).toBe(false)
  })
})
