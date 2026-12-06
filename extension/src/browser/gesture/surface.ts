import type { GestureSurface } from '@/types/api/models.generated'

type MediaSurface = Exclude<GestureSurface, 'dom' | 'mixed'>

const MEDIA_BY_TAG: Record<string, MediaSurface> = {
  VIDEO: 'video',
  CANVAS: 'canvas',
  IMG: 'image',
  PICTURE: 'image',
  IFRAME: 'embed',
  FRAME: 'embed',
  EMBED: 'embed',
  OBJECT: 'embed',
}
const CONTROL_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'])
const MIN_MEDIA_SHARE = 0.25
const MIN_SINGLE_KIND_SHARE = 0.6

function mediaOf(element: Element): MediaSurface | null {
  if (element instanceof SVGSVGElement) return 'image'
  return MEDIA_BY_TAG[element.tagName] ?? null
}

function ownsText(element: Element): boolean {
  if (CONTROL_TAGS.has(element.tagName)) return true
  return Array.from(element.childNodes).some(
    (node) => node.nodeType === Node.TEXT_NODE && Boolean(node.textContent?.trim()),
  )
}

export function surfaceOfStack(stack: Element[]): MediaSurface | 'dom' {
  for (const element of stack) {
    const media = mediaOf(element)
    if (media) return media
    if (ownsText(element)) return 'dom'
  }
  return 'dom'
}

export function surfaceOf(stacks: Element[][]): GestureSurface {
  const counts = new Map<MediaSurface, number>()
  for (const stack of stacks) {
    const surface = surfaceOfStack(stack)
    if (surface !== 'dom') counts.set(surface, (counts.get(surface) ?? 0) + 1)
  }
  const total = Math.max(1, stacks.length)
  const media = Array.from(counts.values()).reduce((sum, count) => sum + count, 0)
  if (media / total < MIN_MEDIA_SHARE) return 'dom'
  const [top, topCount] = Array.from(counts).sort((a, b) => b[1] - a[1])[0]!
  return topCount / total >= MIN_SINGLE_KIND_SHARE ? top : 'mixed'
}

export function videoTimeIn(stacks: Element[][]): number | undefined {
  for (const stack of stacks) {
    const video = stack.find((element) => element instanceof HTMLVideoElement)
    if (video instanceof HTMLVideoElement) return Math.round(video.currentTime * 10) / 10
  }
  return undefined
}
