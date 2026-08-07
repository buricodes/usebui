import type { ActiveDialog, BrowserContext } from '@/types/browserContext'

import { collectButtons } from './collectors/buttonCollector'
import { collectDialogs, describeDialog, findActiveDialog } from './collectors/dialogCollector'
import { collectFocusedElement } from './collectors/focusCollector'
import { collectForms, collectInputs } from './collectors/formCollector'
import { collectHeadings } from './collectors/headingCollector'
import { collectLinks } from './collectors/linkCollector'
import { collectPage } from './collectors/pageCollector'
import { collectPrimaryContent } from './collectors/primaryContentCollector'
import { collectSelectedText } from './collectors/selectionCollector'
import { collectViewport } from './collectors/viewportCollector'

function describeActiveDialog(dialogElement: HTMLElement): ActiveDialog {
  return {
    label: describeDialog(dialogElement),
    headings: collectHeadings(dialogElement),
    buttons: collectButtons(dialogElement),
    links: collectLinks(dialogElement),
    inputs: collectInputs(dialogElement),
  }
}

export function getBrowserContext(): BrowserContext {
  const { url, title } = collectPage()
  const activeDialogElement = findActiveDialog()

  return {
    url,
    title,
    page: {
      headings: collectHeadings(),
      buttons: collectButtons(),
      links: collectLinks(),
      inputs: collectInputs(),
      forms: collectForms(),
    },
    viewport: collectViewport(),
    selection: collectSelectedText(),
    primaryContent: collectPrimaryContent(activeDialogElement ?? document),
    focusedElement: collectFocusedElement(),
    dialogs: collectDialogs(),
    activeDialog: activeDialogElement ? describeActiveDialog(activeDialogElement) : undefined,
    timestamp: Date.now(),
  }
}
