import { BUI_UI_SELECTOR } from './buiUi'
import { allSecretBoxes } from './secretBoxes'
import type { SecretBox } from './secretBoxes'

const COVER_STYLE =
  'position:fixed;inset:0;margin:0;padding:0;border:0;width:auto;height:auto;background:transparent;overflow:visible;pointer-events:none'

function nextPaint(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
}

let capturesRunning = 0
let showBuiAgain: (() => void) | null = null

function hideBuiNow(): () => void {
  const hidden = Array.from(document.querySelectorAll<HTMLElement>(BUI_UI_SELECTOR)).map(
    (element) => ({ element, before: element.style.visibility }),
  )
  hidden.forEach(({ element }) => (element.style.visibility = 'hidden'))
  return () => hidden.forEach(({ element, before }) => (element.style.visibility = before))
}

function hideBuiUi(): () => void {
  if (capturesRunning++ === 0) showBuiAgain = hideBuiNow()
  let restored = false
  return () => {
    if (restored) return
    restored = true
    if (--capturesRunning > 0) return
    showBuiAgain?.()
    showBuiAgain = null
  }
}

function coverLayer(boxes: SecretBox[]): HTMLElement {
  const layer = document.createElement('div')
  layer.setAttribute('popover', 'manual')
  layer.style.cssText = COVER_STYLE
  for (const box of boxes) {
    const cover = document.createElement('div')
    cover.style.cssText = `position:fixed;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;background:#000`
    layer.appendChild(cover)
  }
  return layer
}

async function coverSecretFields(): Promise<() => void> {
  const boxes = await allSecretBoxes()
  if (boxes.length === 0) return () => {}
  const layer = coverLayer(boxes)
  document.documentElement.appendChild(layer)
  try {
    layer.showPopover()
  } catch {
    layer.style.zIndex = '2147483647'
  }
  return () => layer.remove()
}

export async function prepareScreenForCapture(): Promise<() => void> {
  const showBui = hideBuiUi()
  const uncover = await coverSecretFields()
  await nextPaint()
  return () => {
    uncover()
    showBui()
  }
}

const PAINT_LIMIT_MS = 80

export async function hideBuiForCapture(): Promise<() => void> {
  const showBui = hideBuiUi()
  await Promise.race([nextPaint(), new Promise((resolve) => setTimeout(resolve, PAINT_LIMIT_MS))])
  return showBui
}
