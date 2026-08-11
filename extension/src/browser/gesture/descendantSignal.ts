export function getDescendantImageAlt(element: HTMLElement): string | null {
  const image = element.querySelector('img[alt]')
  const alt = image?.getAttribute('alt')?.trim()
  return alt ? alt : null
}
