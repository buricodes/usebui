import { resolveByRef, toRef } from '@/browser/context/domTree'
import { isFullyOnScreen } from '@/lib/geometry'
import { wait } from '@/lib/timing'

const SCROLL_SETTLE_MS = 400
const REF_IN_TEXT = /#\d+/g

export function refsNamedIn(text: string): string[] {
  return text.match(REF_IN_TEXT) ?? []
}

export async function bringRefIntoView(refs: string[]): Promise<HTMLElement | null> {
  const element = refs.map((ref) => resolveByRef(toRef(ref))).find((found) => found !== null)
  if (!element) return null
  if (!isFullyOnScreen(element.getBoundingClientRect())) {
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await wait(SCROLL_SETTLE_MS)
  }
  return element
}
