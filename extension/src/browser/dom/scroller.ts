const MIN_SCROLLER_HEIGHT = 200
const SCROLLABLE_OVERFLOW = /auto|scroll|overlay/
const CANDIDATE_SELECTOR = 'main, [role="main"], section, div'

function overflowsDown(element: Element, slack: number): boolean {
  return element.scrollHeight > element.clientHeight + slack
}

function isScrollBox(element: HTMLElement): boolean {
  if (element.clientHeight < MIN_SCROLLER_HEIGHT || !overflowsDown(element, 20)) return false
  return SCROLLABLE_OVERFLOW.test(getComputedStyle(element).overflowY)
}

function area(element: HTMLElement): number {
  return element.clientWidth * element.clientHeight
}

export function mainScroller(): Element {
  const page = document.scrollingElement ?? document.documentElement
  if (page.scrollHeight > window.innerHeight + 1) return page
  const boxes = Array.from(document.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR)).filter(
    isScrollBox,
  )
  return boxes.reduce<Element>(
    (best, box) => (best === page || area(box) > area(best as HTMLElement) ? box : best),
    page,
  )
}
