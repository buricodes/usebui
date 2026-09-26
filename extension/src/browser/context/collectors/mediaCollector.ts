import type { MediaSurface } from '@/types/browserContext'

const MEDIA_SELECTOR = 'video, canvas, iframe, embed, object, img'
const MIN_VIEWPORT_SHARE = 0.15
const MAX_SURFACES = 3

function kindOf(element: Element): MediaSurface['kind'] {
  switch (element.tagName) {
    case 'VIDEO':
      return 'video'
    case 'CANVAS':
      return 'canvas'
    case 'IMG':
      return 'image'
    default:
      return 'embed'
  }
}

function visibleShare(element: Element): number {
  const r = element.getBoundingClientRect()
  const width = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0)
  const height = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
  if (width <= 0 || height <= 0) return 0
  const style = getComputedStyle(element)
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) {
    return 0
  }
  return (width * height) / (window.innerWidth * window.innerHeight)
}

function labelOf(element: Element): string | undefined {
  const label =
    element.getAttribute('aria-label') ||
    element.getAttribute('title') ||
    element.getAttribute('alt') ||
    ''
  return label.trim().slice(0, 80) || undefined
}

export function collectMedia(): MediaSurface[] | undefined {
  const surfaces = Array.from(document.querySelectorAll(MEDIA_SELECTOR))
    .map((element) => ({ element, share: visibleShare(element) }))
    .filter(({ share }) => share >= MIN_VIEWPORT_SHARE)
    .sort((a, b) => b.share - a.share)
    .slice(0, MAX_SURFACES)
    .map(({ element, share }): MediaSurface => {
      const surface: MediaSurface = {
        kind: kindOf(element),
        share: Math.round(share * 100),
        label: labelOf(element),
      }
      if (element instanceof HTMLVideoElement) {
        surface.paused = element.paused
        surface.time = Math.round(element.currentTime)
        if (Number.isFinite(element.duration)) surface.duration = Math.round(element.duration)
      }
      return surface
    })
  return surfaces.length > 0 ? surfaces : undefined
}
