import type { BrowserContext } from '@/types/browserContext'

import { buildContextTree } from './domTree'
import { findActiveDialog } from './collectors/dialogCollector'
import { collectFocusedElement } from './collectors/focusCollector'
import { collectMedia } from './collectors/mediaCollector'
import { collectPrimaryContent } from './collectors/primaryContentCollector'

export { resolveByRef, findDialogNode } from './domTree'

function selectedText(): string | undefined {
  return window.getSelection()?.toString().trim() || undefined
}

export function getBrowserContext(): BrowserContext {
  const activeDialogElement = findActiveDialog()

  return {
    url: window.location.href,
    title: document.title,
    viewport: { scrollY: window.scrollY, width: window.innerWidth, height: window.innerHeight },
    selection: selectedText(),
    primaryContent: collectPrimaryContent(activeDialogElement ?? document),
    focusedElement: collectFocusedElement(),
    media: collectMedia(),
    tree: buildContextTree(),
    timestamp: Date.now(),
  }
}
