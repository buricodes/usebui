import { describe, expect, it } from 'vitest'

import { isCrawlable, normalizeUrl, urlTemplate } from './urls'

describe('normalizeUrl', () => {
  it('drops tracking parameters, sorts the rest and trims a trailing slash', () => {
    expect(normalizeUrl('https://a.com/docs/?utm_source=x&b=2&a=1&gclid=9')).toBe(
      'https://a.com/docs?a=1&b=2',
    )
  })

  it('resolves relative links against the page', () => {
    expect(normalizeUrl('../invoices', 'https://a.com/app/settings/')).toBe(
      'https://a.com/app/invoices',
    )
  })

  it('keeps hash routes but drops plain anchors', () => {
    expect(normalizeUrl('https://a.com/#/invoices')).toBe('https://a.com/#/invoices')
    expect(normalizeUrl('https://a.com/page#section')).toBe('https://a.com/page')
  })

  it('refuses links that are not web pages', () => {
    expect(normalizeUrl('mailto:me@a.com')).toBeNull()
    expect(normalizeUrl('javascript:void(0)')).toBeNull()
    expect(normalizeUrl('http://[broken')).toBeNull()
  })
})

describe('isCrawlable', () => {
  const origin = 'https://a.com'

  it('never visits pages that sign out or delete things', () => {
    for (const path of [
      '/logout',
      '/sign-out',
      '/account/delete',
      '/billing/unsubscribe',
      '/keys/revoke',
    ]) {
      expect(isCrawlable(`${origin}${path}`, origin)).toBe(false)
    }
  })

  it('stays on the same site and skips files', () => {
    expect(isCrawlable('https://other.com/docs', origin)).toBe(false)
    expect(isCrawlable(`${origin}/report.pdf`, origin)).toBe(false)
    expect(isCrawlable(`${origin}/invoices`, origin)).toBe(true)
  })
})

describe('urlTemplate', () => {
  it('replaces ids with a placeholder', () => {
    expect(urlTemplate('https://a.com/homes/42/logs?entry=1234')).toBe(
      'https://a.com/homes/:id/logs?entry=%3Aid',
    )
  })

  it('returns null when the page has no id', () => {
    expect(urlTemplate('https://a.com/settings/billing')).toBeNull()
  })
})
