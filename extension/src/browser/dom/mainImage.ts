const META_IMAGE = 'meta[property="og:image"], meta[name="twitter:image"]'
const LINK_IMAGE = 'link[rel="image_src"]'
const MIN_SIDE = 160

export function absoluteImage(src: string | null | undefined, base: string): string | undefined {
  if (!src) return undefined
  try {
    const url = new URL(src, base)
    return url.protocol === 'https:' ? url.href : undefined
  } catch {
    return undefined
  }
}

function imageArea(image: HTMLImageElement): number {
  const box = image.getBoundingClientRect()
  const shown = box.width >= MIN_SIDE && box.height >= MIN_SIDE ? box.width * box.height : 0
  const natural = image.naturalWidth >= MIN_SIDE && image.naturalHeight >= MIN_SIDE
  return Math.max(shown, natural ? image.naturalWidth * image.naturalHeight : 0)
}

function largestImage(): string | undefined {
  let best: { src: string; area: number } | undefined
  for (const image of document.images) {
    const src = absoluteImage(image.currentSrc || image.src, location.href)
    if (!src || image.getBoundingClientRect().top > window.innerHeight * 1.5) continue
    const area = imageArea(image)
    if (area > 0 && (!best || area > best.area)) best = { src, area }
  }
  return best?.src
}

export function mainImage(): string | undefined {
  const meta = document.querySelector<HTMLMetaElement>(META_IMAGE)?.content
  const link = document.querySelector<HTMLLinkElement>(LINK_IMAGE)?.href
  return absoluteImage(meta, location.href) ?? absoluteImage(link, location.href) ?? largestImage()
}
