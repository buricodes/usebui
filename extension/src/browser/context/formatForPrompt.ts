import type { BrowserContext, LabeledElement } from '@/types/browserContext'

function listOrNone(items: string[]): string {
  return items.length > 0 ? items.join(', ') : 'none'
}

function describeLabeledElement(element: LabeledElement): string {
  if (element.selected) return `${element.label} (currently selected)`
  if (element.current) return `${element.label} (current page)`
  return element.label
}

function listLabeledOrNone(items: LabeledElement[]): string {
  return listOrNone(items.map(describeLabeledElement))
}

export function formatBrowserContext(context: BrowserContext): string {
  const inputSummaries = context.page.inputs.map((input) => `${input.label} (${input.type})`)

  const lines = [
    `Page: "${context.title}" (${context.url})`,
    `Visible headings: ${listOrNone(context.page.headings)}`,
    `Visible buttons: ${listLabeledOrNone(context.page.buttons)}`,
    `Visible links: ${listLabeledOrNone(context.page.links)}`,
    `Visible inputs: ${listOrNone(inputSummaries)}`,
    `Open dialogs: ${listOrNone(context.dialogs)}`,
    context.selection ? `Selected text: "${context.selection}"` : null,
    context.primaryContent ? `Primary content: "${context.primaryContent}"` : null,
    context.focusedElement
      ? `Currently focused: ${context.focusedElement.label ?? context.focusedElement.type}` +
        (context.focusedElement.value ? ` (current value: "${context.focusedElement.value}")` : '')
      : null,
  ]

  if (context.activeDialog) {
    const dialogInputSummaries = context.activeDialog.inputs.map(
      (input) => `${input.label} (${input.type})`,
    )
    lines.push(
      `A dialog titled "${context.activeDialog.label}" is currently open. Its buttons: ` +
        `${listLabeledOrNone(context.activeDialog.buttons)}. Its inputs: ${listOrNone(dialogInputSummaries)}. ` +
        `The background page's buttons/inputs listed above are not directly interactable while this ` +
        `dialog is open — prefer a target from inside the dialog instead.`,
    )
  }

  return lines.filter((line): line is string => line !== null).join('\n')
}
