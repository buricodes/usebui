import { compareContexts } from '@/verification/compareContexts'
import type { BrowserContext } from '@/types/browserContext'

export type CaptureSignature = {
  context: BrowserContext
  scrollX: number
  scrollY: number
  width: number
  height: number
}

let lastCapture: CaptureSignature | null = null

export function captureSignature(context: BrowserContext): CaptureSignature {
  return {
    context,
    scrollX: window.scrollX,
    scrollY: window.scrollY,
    width: window.innerWidth,
    height: window.innerHeight,
  }
}

export function canReuseCapture(now: CaptureSignature): boolean {
  if (!lastCapture) return false
  if (
    now.scrollX !== lastCapture.scrollX ||
    now.scrollY !== lastCapture.scrollY ||
    now.width !== lastCapture.width ||
    now.height !== lastCapture.height
  ) {
    return false
  }
  const change = compareContexts(lastCapture.context, now.context)
  return !change.urlChanged && !change.contextChanged
}

export function rememberCapture(signature: CaptureSignature) {
  lastCapture = signature
}
