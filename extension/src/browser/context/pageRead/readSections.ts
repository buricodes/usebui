import { HEADING_SELECTOR, collapseWhitespace } from '@/browser/dom'

import type { FoldedSections, PageLine } from './foldSections'
import { foldSections } from './foldSections'
import { isSkippedText, visibleOnce } from './pageRoot'

const BLOCK_SELECTOR = `${HEADING_SELECTOR}, p, li, blockquote, pre, dd, dt, figcaption, div, section, article, main, body`

function blockOf(node: Text, root: HTMLElement): HTMLElement | null {
  const block = node.parentElement?.closest<HTMLElement>(BLOCK_SELECTOR) ?? null
  return block && root.contains(block) ? block : root
}

function lineFor(block: HTMLElement, pieces: string[]): PageLine | null {
  const text = collapseWhitespace(pieces.join(' '))
  if (!text) return null
  const heading = block.matches(HEADING_SELECTOR)
  return { text: block.tagName === 'LI' ? `• ${text}` : text, heading }
}

function collectLines(root: HTMLElement): PageLine[] {
  const visible = visibleOnce()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const lines: PageLine[] = []
  let block: HTMLElement | null = null
  let pieces: string[] = []

  const flush = () => {
    const line = block ? lineFor(block, pieces) : null
    if (line) lines.push(line)
    pieces = []
  }

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text
    const parent = text.parentElement
    if (!parent || !text.data.trim() || isSkippedText(parent, root)) continue
    const owner = blockOf(text, root)
    if (!owner || !visible(owner)) continue
    if (owner !== block) {
      flush()
      block = owner
    }
    pieces.push(text.data)
  }
  flush()
  return lines
}

export function readSections(root: HTMLElement, maxChars: number): FoldedSections {
  return foldSections(collectLines(root), maxChars)
}
