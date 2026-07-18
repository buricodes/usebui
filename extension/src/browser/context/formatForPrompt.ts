import type { BrowserContext } from '@/types/browserContext'

function listOrNone(items: string[]): string {
  return items.length > 0 ? items.join(', ') : 'none'
}

export function formatBrowserContext(context: BrowserContext): string {
  const inputSummaries = context.page.inputs.map((input) => `${input.label} (${input.type})`)

  return [
    `Page: "${context.title}" (${context.url})`,
    `Visible headings: ${listOrNone(context.page.headings)}`,
    `Visible buttons: ${listOrNone(context.page.buttons)}`,
    `Visible links: ${listOrNone(context.page.links)}`,
    `Visible inputs: ${listOrNone(inputSummaries)}`,
    `Open dialogs: ${listOrNone(context.dialogs)}`,
    context.selection ? `Selected text: "${context.selection}"` : null,
    context.focusedElement
      ? `Currently focused: ${context.focusedElement.label ?? context.focusedElement.type}`
      : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n')
}
