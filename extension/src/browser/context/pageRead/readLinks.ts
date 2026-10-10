import { collapseWhitespace } from '@/browser/dom'
import type { PageLink } from '@/types/api/models.generated'

import { isPageChrome, visibleOnce } from './pageRoot'

const MAX_LINKS = 60
const MIN_TEXT = 3
const MAX_TEXT = 120

export function addressOf(href: string): string | null {
  try {
    const url = new URL(href)
    if (!/^https?:$/.test(url.protocol)) return null
    url.hash = ''
    return url.href
  } catch {
    return null
  }
}

function linkText(anchor: HTMLAnchorElement): string {
  return collapseWhitespace(anchor.innerText || anchor.getAttribute('aria-label') || anchor.title)
}

export function readLinks(root: HTMLElement): PageLink[] {
  const visible = visibleOnce()
  const here = addressOf(location.href)
  const seen = new Set<string>(here ? [here] : [])
  const links: PageLink[] = []
  for (const anchor of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = addressOf(anchor.href)
    const text = linkText(anchor)
    if (!href || seen.has(href) || text.length < MIN_TEXT || text.length > MAX_TEXT) continue
    if (!visible(anchor) || isPageChrome(anchor, root)) continue
    seen.add(href)
    links.push({ text, href })
    if (links.length >= MAX_LINKS) break
  }
  return links
}
