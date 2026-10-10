import { describe, expect, it } from 'vitest'

const SOURCES = import.meta.glob<string>('../**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const RAW_STYLES = [/<button/, /text-\[\d/]

describe('kit only', () => {
  it('keeps buttons and font sizes inside the kit', () => {
    const offenders = Object.entries(SOURCES)
      .filter(([path]) => !path.startsWith('./'))
      .flatMap(([path, source]) =>
        RAW_STYLES.filter((pattern) => pattern.test(source)).map(
          (pattern) => `${path} uses ${pattern.source}`,
        ),
      )
    expect(Object.keys(SOURCES).length).toBeGreaterThan(30)
    expect(offenders).toEqual([])
  })
})
