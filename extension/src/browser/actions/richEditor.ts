import { collapseWhitespace } from '@/browser/dom'
import type { TrustedInputResult } from '@/services/trustedInput/protocol'
import { sendTrustedInput } from '@/services/trustedInput/trustedInputClient'

import { readElementValue } from './elementFiller'

const HIDDEN_HELPER_MAX_PX = 4
const CHECKED_TAIL_LINES = 8

function hasInvisibleText(style: CSSStyleDeclaration): boolean {
  return style.color === 'transparent' || /rgba\(.*,\s*0\)$/.test(style.color)
}

function isHiddenHelper(element: HTMLElement): boolean {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) return false
  const rect = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  return (
    rect.width <= HIDDEN_HELPER_MAX_PX ||
    rect.height <= HIDDEN_HELPER_MAX_PX ||
    Number(style.opacity) === 0 ||
    hasInvisibleText(style)
  )
}

export function isRichEditor(element: HTMLElement): boolean {
  return element.isContentEditable || isHiddenHelper(element)
}

function pasteText(element: HTMLElement, text: string): boolean {
  const clipboardData = new DataTransfer()
  clipboardData.setData('text/plain', text)
  const paste = new ClipboardEvent('paste', {
    clipboardData,
    bubbles: true,
    cancelable: true,
    composed: true,
  })
  return !element.dispatchEvent(paste)
}

export async function replaceEditorText(
  element: HTMLElement,
  text: string,
): Promise<TrustedInputResult> {
  element.focus()
  const selected = await sendTrustedInput([{ kind: 'selectAll' }])
  if (selected !== 'done') return selected
  if (!pasteText(element, text)) await sendTrustedInput([{ kind: 'insertText', text }])
  return 'done'
}

function checkedLine(value: string): string {
  const lines = value.split('\n').map(collapseWhitespace).slice(-CHECKED_TAIL_LINES)
  return lines.reduce((longest, line) => (line.length > longest.length ? line : longest), '')
}

export function editorShows(element: HTMLElement, value: string): boolean {
  const line = checkedLine(value)
  if (!line) return false
  const shown = element.isContentEditable
    ? element.innerText
    : `${readElementValue(element)} ${document.body.innerText}`
  return collapseWhitespace(shown).includes(line)
}
