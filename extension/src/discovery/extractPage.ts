import { HEADING_SELECTOR } from '@/browser/dom/selectors'
import { JEV_MAX_CHOICES } from '@/const/jev'
import type { DiscoveryLandmark, PageHeading, PageLink, PageSnapshot } from '@/types/discovery'

import { isCrawlable, normalizeUrl } from './urls'

const MAX_HEADINGS = 60
const MAX_TEXT_CHARS = 12000
const MAX_LABEL_CHARS = 80
const MAX_DESCRIPTION_CHARS = 160
const CARD_TEXT_THRESHOLD = 40
const HIDDEN_SELECTOR = [
  '[hidden]',
  '[aria-hidden="true"]',
  '[style*="display:none"]',
  '[style*="display: none"]',
  '[style*="visibility:hidden"]',
  '[style*="visibility: hidden"]',
].join(', ')
const NON_CONTENT_SELECTOR =
  'script, style, noscript, template, svg, iframe, nav, aside, header, footer'
const TOP_HEADING_SELECTOR = 'h1, h2, h3'
const SECTION_LABEL_SELECTOR =
  'h1, h2, h3, h4, h5, h6, [role="heading"], p, span, strong, label, div'
const TOGGLE_SELECTOR = 'button, summary, [aria-expanded]'
const SIDEBAR_HINT = /^[\w-]*(sidebar|sidenav|side-nav)[\w-]*$/i
const NAV_CONTAINER_SELECTOR =
  'aside, nav, header, footer, [role="navigation"], [role="complementary"], [role="banner"], [role="contentinfo"]'
const LANDMARK_RANK: Record<DiscoveryLandmark, number> = {
  sidebar: 0,
  'top nav': 1,
  body: 2,
  footer: 3,
}

function clean(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

function spacedText(node: Node): string {
  const parts: string[] = []
  const walker = node.ownerDocument?.createTreeWalker(node, NodeFilter.SHOW_TEXT)
  while (walker?.nextNode()) parts.push(walker.currentNode.nodeValue ?? '')
  return clean(parts.join(' '))
}

function hasSidebarHint(element: Element): boolean {
  for (let current: Element | null = element; current; current = current.parentElement) {
    if (SIDEBAR_HINT.test(current.id)) return true
    if (Array.from(current.classList).some((name) => SIDEBAR_HINT.test(name))) return true
  }
  return false
}

function landmarkOf(element: Element): DiscoveryLandmark {
  if (element.closest('footer, [role="contentinfo"]')) return 'footer'
  if (element.closest('aside, [role="complementary"]') || hasSidebarHint(element)) {
    return 'sidebar'
  }
  if (element.closest('header, [role="banner"]')) return 'top nav'
  if (element.closest('nav, [role="navigation"]')) return 'sidebar'
  return 'body'
}

function cardTitle(anchor: HTMLAnchorElement): string | undefined {
  const heading = anchor.querySelector(HEADING_SELECTOR)
  if (heading) return spacedText(heading) || undefined
  const blocks = Array.from(anchor.querySelectorAll('span, p, div, strong')).filter(
    (block) => block.children.length === 0 && clean(block.textContent),
  )
  return blocks.length >= 2 ? clean(blocks[0]?.textContent) : undefined
}

function linkText(anchor: HTMLAnchorElement): { label: string; description?: string } {
  const ariaLabel = clean(anchor.getAttribute('aria-label'))
  if (ariaLabel) return { label: ariaLabel.slice(0, MAX_LABEL_CHARS) }
  const full = spacedText(anchor)
  const title = full.length > CARD_TEXT_THRESHOLD ? cardTitle(anchor) : undefined
  if (title && title !== full) {
    const description = clean(full.replace(title, '')).slice(0, MAX_DESCRIPTION_CHARS)
    return { label: title.slice(0, MAX_LABEL_CHARS), description: description || undefined }
  }
  const label =
    full ||
    clean(anchor.getAttribute('title')) ||
    clean(anchor.querySelector('img')?.getAttribute('alt'))
  return { label: label.slice(0, MAX_LABEL_CHARS) }
}

function labelBefore(parent: Element, branch: Element): string | undefined {
  let candidate: string | undefined
  for (const sibling of Array.from(parent.children)) {
    if (sibling === branch) return candidate
    if (sibling.querySelector('a[href]')) continue
    const text = spacedText(sibling)
    if (text.length < 2 || text.length > 60) continue
    const toggle = sibling.matches(TOGGLE_SELECTOR)
      ? sibling
      : sibling.querySelector(TOGGLE_SELECTOR)
    if (toggle) {
      const isOpen = toggle.getAttribute('aria-expanded') !== 'false'
      if (isOpen && sibling.nextElementSibling === branch) candidate = text
      continue
    }
    if (sibling.matches(SECTION_LABEL_SELECTOR)) candidate = text
  }
  return undefined
}

function groupPath(anchor: Element): string | undefined {
  const stop = anchor.closest(NAV_CONTAINER_SELECTOR)
  if (!stop) return undefined
  const labels: string[] = []
  let branch: Element = anchor
  let parent = anchor.parentElement
  while (parent && labels.length < 2) {
    const label = labelBefore(parent, branch)
    if (label && !labels.includes(label)) labels.unshift(label)
    if (parent === stop) break
    branch = parent
    parent = parent.parentElement
  }
  return labels.length > 0 ? labels.join(' > ') : undefined
}

function headingId(heading: Element): string {
  return heading.id || heading.querySelector('[id]')?.id || ''
}

function collectContentText(doc: Document): string {
  const root = doc.querySelector('main, [role="main"], article') ?? doc.body
  if (!root) return ''
  const clone = root.cloneNode(true) as Element
  clone.querySelectorAll(`${NON_CONTENT_SELECTOR}, ${HIDDEN_SELECTOR}`).forEach((node) => {
    node.remove()
  })
  return spacedText(clone).slice(0, MAX_TEXT_CHARS)
}

export function extractPage(doc: Document, pageUrl: string): PageSnapshot {
  const baseHref = doc.querySelector('base[href]')?.getAttribute('href')
  const base = baseHref ? new URL(baseHref, pageUrl).toString() : pageUrl
  const origin = new URL(pageUrl).origin
  const selfUrl = normalizeUrl(pageUrl)

  const headings: PageHeading[] = []
  const linksByUrl = new Map<string, PageLink>()
  let currentHeading: string | undefined
  let location: string[] | undefined
  let locationIsCurrent = false

  for (const element of Array.from(doc.querySelectorAll(`${TOP_HEADING_SELECTOR}, a[href]`))) {
    if (element.closest(HIDDEN_SELECTOR)) continue

    if (element.matches(TOP_HEADING_SELECTOR)) {
      const text = spacedText(element)
      if (!text) continue
      if (!element.closest(NAV_CONTAINER_SELECTOR)) currentHeading = text
      if (headings.length < MAX_HEADINGS) {
        headings.push({ id: headingId(element), text, level: Number(element.tagName[1]) })
      }
      continue
    }

    const anchor = element as HTMLAnchorElement
    if (anchor.hasAttribute('download')) continue
    const href = normalizeUrl(anchor.getAttribute('href') ?? '', base)
    if (!href) continue
    const { label, description } = linkText(anchor)
    if (!label) continue
    const landmark = landmarkOf(anchor)

    if (href === selfUrl) {
      const isCurrent = anchor.getAttribute('aria-current') === 'page'
      const hasVisibleText = spacedText(anchor) !== ''
      if (
        landmark === 'sidebar' &&
        hasVisibleText &&
        (!location || (isCurrent && !locationIsCurrent))
      ) {
        const path = groupPath(anchor)
        location = [...(path ? path.split(' > ') : []), label]
        locationIsCurrent = isCurrent
      }
      continue
    }

    if (landmark === 'footer' || !isCrawlable(href, origin)) continue
    const existing = linksByUrl.get(href)
    if (existing && LANDMARK_RANK[existing.landmark] <= LANDMARK_RANK[landmark]) continue

    const path = landmark === 'body' ? currentHeading : groupPath(anchor)
    linksByUrl.set(href, { id: '', label, href, landmark, path, description })
  }

  const links = Array.from(linksByUrl.values())
    .sort((a, b) => LANDMARK_RANK[a.landmark] - LANDMARK_RANK[b.landmark])
    .slice(0, JEV_MAX_CHOICES)
    .map((link, index) => ({ ...link, id: `l${index}` }))

  return {
    url: pageUrl,
    title: clean(doc.title) || headings[0]?.text || pageUrl,
    headings,
    text: collectContentText(doc),
    links,
    location,
  }
}
