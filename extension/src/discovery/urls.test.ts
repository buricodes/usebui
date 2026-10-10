import { describe, expect, it } from 'vitest'

import { isCrawlable, isSafeToRead, normalizeUrl, urlTemplate } from './urls'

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

describe('isSafeToRead', () => {
  it('reads ordinary web pages', () => {
    expect(isSafeToRead('https://shop.test/laptops/aero-14')).toBe(true)
    expect(isSafeToRead('http://8.8.8.8/page')).toBe(true)
  })

  it('refuses other schemes and pages that change an account', () => {
    expect(isSafeToRead('javascript:alert(1)')).toBe(false)
    expect(isSafeToRead('file:///etc/passwd')).toBe(false)
    expect(isSafeToRead('https://shop.test/account/delete?confirm=1')).toBe(false)
    expect(isSafeToRead('https://shop.test/logout')).toBe(false)
    expect(isSafeToRead('https://shop.test/account?action=logout')).toBe(false)
  })

  it('refuses local and private addresses from a public page', () => {
    const from = 'https://evil.test/post'
    for (const url of [
      'http://localhost:8080/admin',
      'http://127.0.0.1/',
      'http://192.168.1.1/apply?dns=1',
      'http://10.0.0.5/',
      'http://172.20.1.1/',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'http://intranet/wiki',
      'http://printer.local/',
      'http://jira.corp.internal/browse/X-1',
      'http://localhost./admin',
      'http://printer.local./',
      'http://2130706433/',
    ]) {
      expect(isSafeToRead(url, from), url).toBe(false)
    }
  })

  it('reads a local address only from a page on that same host', () => {
    expect(isSafeToRead('http://intranet/wiki/b', 'http://intranet/wiki/a')).toBe(true)
    expect(isSafeToRead('http://intranet/wiki/b', 'http://other/wiki')).toBe(false)
  })

  it('treats addresses that only look private as public', () => {
    expect(isSafeToRead('https://172.32.0.1/')).toBe(true)
    expect(isSafeToRead('https://10x.example.com/')).toBe(true)
    expect(isSafeToRead('https://[2001:4860:4860::8888]/')).toBe(true)
  })
})
