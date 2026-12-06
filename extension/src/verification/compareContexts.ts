import { findDialogNode } from '@/browser/context'
import type { BrowserContext, ContextVerification } from '@/types/browserContext'

export function compareContexts(
  before: BrowserContext,
  after: BrowserContext,
): ContextVerification {
  const urlChanged = before.url !== after.url
  const titleChanged = before.title !== after.title
  const focusedElementChanged =
    JSON.stringify(before.focusedElement) !== JSON.stringify(after.focusedElement)
  const dialogsChanged =
    JSON.stringify(findDialogNode(before.tree)) !== JSON.stringify(findDialogNode(after.tree))
  const selectionChanged = before.selection !== after.selection
  const pageContentChanged = JSON.stringify(before.tree) !== JSON.stringify(after.tree)

  return {
    urlChanged,
    titleChanged,
    focusedElementChanged,
    dialogsChanged,
    contextChanged: pageContentChanged || dialogsChanged || selectionChanged,
  }
}
