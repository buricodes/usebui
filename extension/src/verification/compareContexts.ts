import type { BrowserContext, ContextVerification } from '@/types/browserContext'

function pageContentSignature(context: BrowserContext): string {
  return JSON.stringify({
    headings: context.page.headings,
    buttons: context.page.buttons,
    links: context.page.links,
    inputs: context.page.inputs,
    forms: context.page.forms,
  })
}

export function compareContexts(
  before: BrowserContext,
  after: BrowserContext,
): ContextVerification {
  const urlChanged = before.url !== after.url
  const titleChanged = before.title !== after.title
  const focusedElementChanged =
    JSON.stringify(before.focusedElement) !== JSON.stringify(after.focusedElement)
  const dialogsChanged = JSON.stringify(before.dialogs) !== JSON.stringify(after.dialogs)
  const selectionChanged = before.selection !== after.selection
  const pageContentChanged = pageContentSignature(before) !== pageContentSignature(after)

  return {
    urlChanged,
    titleChanged,
    focusedElementChanged,
    dialogsChanged,
    contextChanged: pageContentChanged || dialogsChanged || selectionChanged,
  }
}
