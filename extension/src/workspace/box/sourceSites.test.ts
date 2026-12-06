import { describe, expect, it } from 'vitest'

import { sourceSites } from './sourceSites'

const cite = (site: string, id: string) => ({ id, title: site, url: `https://${site}/${id}`, site })

describe('sourceSites', () => {
  it('lists each site once and counts the rest', () => {
    const citations = [
      cite('a.com', '1'),
      cite('a.com', '2'),
      ...['b', 'c', 'd', 'e', 'f', 'g'].map((name) => cite(`${name}.com`, name)),
    ]
    const { shown, more } = sourceSites(citations)
    expect(shown.map((entry) => entry.site)).toEqual(['a.com', 'b.com', 'c.com', 'd.com', 'e.com'])
    expect(more).toBe(2)
  })
})
