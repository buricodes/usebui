import type { PenTrace } from '@/annotation/renderAnnotations'
import { bringRefIntoView } from '@/browser/actions/bringIntoView'
import { centreOf } from '@/lib/geometry'

const GLIDE_MS = 450

export async function pointAtRefs(refs: string[], trace: PenTrace | undefined): Promise<void> {
  if (!trace || refs.length === 0) return
  const element = await bringRefIntoView(refs)
  if (element) trace([centreOf(element.getBoundingClientRect())], GLIDE_MS)
}
