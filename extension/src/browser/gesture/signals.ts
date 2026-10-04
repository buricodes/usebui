export function getDescendantImageAlt(element: HTMLElement): string | null {
  const image = element.querySelector('img[alt]')
  const alt = image?.getAttribute('alt')?.trim()
  return alt ? alt : null
}

export function getBackgroundImageUrl(element: HTMLElement): string | null {
  const backgroundImage = getComputedStyle(element).backgroundImage
  const match = backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)
  return match?.[1] ?? null
}

function isRealPseudoContent(content: string): boolean {
  return content !== 'none' && content !== 'normal' && content !== '""' && content !== "''"
}

export function hasIconGlyph(element: HTMLElement): boolean {
  return (
    isRealPseudoContent(getComputedStyle(element, '::before').content) ||
    isRealPseudoContent(getComputedStyle(element, '::after').content)
  )
}
