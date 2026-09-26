import type { BrowserContext } from '@/types/browserContext'

import { buildContextTree } from './domTree'
import { findActiveDialog } from './collectors/dialogCollector'
import { collectFocusedElement } from './collectors/focusCollector'
import { collectMedia } from './collectors/mediaCollector'
import { collectPage } from './collectors/pageCollector'
import { collectPrimaryContent } from './collectors/primaryContentCollector'
import { collectSelectedText } from './collectors/selectionCollector'
import { collectViewport } from './collectors/viewportCollector'

export { resolveByRef, findDialogNode } from './domTree'

export function getBrowserContext(): BrowserContext {
  const { url, title } = collectPage()
  const activeDialogElement = findActiveDialog()

  return {
    url,
    title,
    viewport: collectViewport(),
    selection: collectSelectedText(),
    primaryContent: collectPrimaryContent(activeDialogElement ?? document),
    focusedElement: collectFocusedElement(),
    media: collectMedia(),
    tree: buildContextTree(),
    timestamp: Date.now(),
  }
}
