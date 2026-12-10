const DOCS_INPUT = 'iframe.docs-texteventtarget-iframe'
const BLOCKS = 'h1, h2, h3, h4, h5, h6, p, li, pre, blockquote'

export type PasteOutcome = 'handled' | 'inserted' | 'ignored'

function rowText(row: HTMLTableRowElement): string {
  return [...row.cells].map((cell) => (cell.textContent ?? '').trim()).join('\t')
}

export function plainFromHtml(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  const rows = [...body.querySelectorAll('tr')]
  if (rows.length > 0) return rows.map(rowText).join('\n')
  const blocks = [...body.querySelectorAll(BLOCKS)].map((block) => (block.textContent ?? '').trim())
  return blocks.length > 0 ? blocks.join('\n') : (body.textContent ?? '').trim()
}

function docsInput(): HTMLElement | null {
  const inner = document.querySelector<HTMLIFrameElement>(DOCS_INPUT)?.contentDocument
  return inner?.querySelector<HTMLElement>('[contenteditable=true]') ?? inner?.body ?? null
}

function innermostFocus(): HTMLElement | null {
  let element: Element | null = document.activeElement
  while (element instanceof HTMLIFrameElement && element.contentDocument?.activeElement) {
    element = element.contentDocument.activeElement
  }
  const owner = element?.ownerDocument
  return element instanceof HTMLElement && element !== owner?.body ? element : null
}

export function pasteTarget(): HTMLElement | null {
  return docsInput() ?? innermostFocus()
}

function insertByHand(target: HTMLElement, html: string, plain: string): boolean {
  const doc = target.ownerDocument
  if (target.isContentEditable) return doc.execCommand('insertHTML', false, html)
  return doc.execCommand('insertText', false, plain)
}

export function pasteRich(target: HTMLElement, html: string): PasteOutcome {
  target.focus({ preventScroll: true })
  const plain = plainFromHtml(html)
  const data = new DataTransfer()
  data.setData('text/html', html)
  data.setData('text/plain', plain)
  const event = new ClipboardEvent('paste', {
    clipboardData: data,
    bubbles: true,
    cancelable: true,
  })
  if (!target.dispatchEvent(event)) return 'handled'
  return insertByHand(target, html, plain) ? 'inserted' : 'ignored'
}
