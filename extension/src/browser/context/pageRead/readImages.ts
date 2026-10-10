import { HEADING_SELECTOR, collapseWhitespace } from '@/browser/dom'
import type { PageImage } from '@/types/api/models.generated'

import { isPageChrome, visibleOnce } from './pageRoot'
import { addressOf } from './readLinks'

const MAX_IMAGES = 40
const MIN_SIDE = 64
const MAX_NEAR_CHARS = 120
const CARD_DEPTH = 5

function sourceOf(image: HTMLImageElement): string | null {
  const src = image.currentSrc || image.src
  return /^https?:/i.test(src) ? src : null
}

function shortText(text: string | null | undefined): string {
  const clean = collapseWhitespace(text ?? '')
  return clean.length > MAX_NEAR_CHARS ? `${clean.slice(0, MAX_NEAR_CHARS)}…` : clean
}

function nearText(image: HTMLImageElement): string {
  let ancestor = image.parentElement
  for (let depth = 0; ancestor && depth < CARD_DEPTH; depth += 1) {
    const heading = ancestor.querySelector<HTMLElement>(HEADING_SELECTOR)
    if (heading) return shortText(heading.innerText)
    const link = ancestor.querySelector<HTMLAnchorElement>('a[href]')
    const linkText = link ? shortText(link.innerText || link.getAttribute('aria-label')) : ''
    if (linkText) return linkText
    ancestor = ancestor.parentElement
  }
  return ''
}

function describeImage(image: HTMLImageElement, src: string): PageImage {
  const rect = image.getBoundingClientRect()
  const alt = shortText(image.alt)
  const near = nearText(image)
  const href = image.closest<HTMLAnchorElement>('a[href]')?.href
  const link = href ? addressOf(href) : null
  return {
    src,
    ...(alt ? { alt } : {}),
    ...(near ? { near } : {}),
    ...(link ? { link } : {}),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

export function readImages(root: HTMLElement): PageImage[] {
  const visible = visibleOnce()
  const seen = new Set<string>()
  const images: PageImage[] = []
  for (const image of root.querySelectorAll<HTMLImageElement>('img')) {
    const src = sourceOf(image)
    const rect = image.getBoundingClientRect()
    if (!src || seen.has(src) || rect.width < MIN_SIDE || rect.height < MIN_SIDE) continue
    if (!visible(image) || isPageChrome(image, root)) continue
    seen.add(src)
    images.push(describeImage(image, src))
    if (images.length >= MAX_IMAGES) break
  }
  return images
}
