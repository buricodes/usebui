import { describe, expect, it } from 'vitest'

import {
  onlyCitations,
  replaceCitations,
  splitCitations,
  splitLinks,
  splitStrong,
  withoutLinks,
} from './textRuns'

describe('splitStrong', () => {
  it('marks text between double stars as strong', () => {
    expect(splitStrong('A **big** win')).toEqual([
      { text: 'A ', strong: false },
      { text: 'big', strong: true },
      { text: ' win', strong: false },
    ])
  })

  it('keeps plain text as one run', () => {
    expect(splitStrong('plain')).toEqual([{ text: 'plain', strong: false }])
  })

  it('treats an unclosed marker as strong to the end', () => {
    expect(splitStrong('**open')).toEqual([{ text: 'open', strong: true }])
  })
})

describe('splitCitations', () => {
  it('pulls source markers out of the text', () => {
    expect(splitCitations('Check the guide [s2, s5]. Then [s3]')).toEqual([
      { text: 'Check the guide' },
      { cite: ['s2', 's5'] },
      { text: '. Then' },
      { cite: ['s3'] },
    ])
  })

  it('leaves ordinary brackets alone', () => {
    expect(splitCitations('A list [see below]')).toEqual([{ text: 'A list [see below]' }])
  })
})

describe('replaceCitations', () => {
  it('rewrites each marker', () => {
    expect(replaceCitations('Read this [s1,s2].', (ids) => ` (${ids.length})`)).toBe(
      'Read this (2).',
    )
  })
})

describe('onlyCitations', () => {
  it('spots text that is nothing but source markers', () => {
    expect(onlyCitations(' [s1].')).toBe(true)
    expect(onlyCitations('No due date shown [s1].')).toBe(false)
    expect(onlyCitations('Plain text')).toBe(false)
  })
})

describe('splitLinks', () => {
  it('turns markdown links into labelled links and keeps the rest as text', () => {
    expect(splitLinks('See [COBALT](https://shop.test/c) now')).toEqual([
      { text: 'See ' },
      { label: 'COBALT', url: 'https://shop.test/c' },
      { text: ' now' },
    ])
    expect(withoutLinks('[HAZE Aeres](https://shop.test/h)')).toBe('HAZE Aeres')
    expect(splitLinks('no links [s1]')).toEqual([{ text: 'no links [s1]' }])
  })
})

describe('splitLinks with bare addresses', () => {
  it('makes a bare address clickable without its trailing full stop', () => {
    const url = 'https://docs.google.com/spreadsheets/d/11IBBy/edit'
    expect(splitLinks(`The sheet: ${url}.`)).toEqual([
      { text: 'The sheet: ' },
      { label: url, url },
      { text: '.' },
    ])
  })
})
