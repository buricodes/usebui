import { HAND_FONT_FAMILY } from '@/annotation/Annotator'

const HAND_FONT_FILE = 'fonts/caveat-600.woff2'

let loading: Promise<void> | null = null

export function loadHandFont(): Promise<void> {
  loading ??= (async () => {
    const response = await fetch(chrome.runtime.getURL(HAND_FONT_FILE))
    const face = new FontFace(HAND_FONT_FAMILY, await response.arrayBuffer(), { weight: '600' })
    await face.load()
    document.fonts.add(face)
  })().catch(() => undefined)
  return loading
}
