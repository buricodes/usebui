import type { BrowserContext } from '@/types/browserContext'

import { collectButtons } from './collectors/buttonCollector'
import { collectDialogs } from './collectors/dialogCollector'
import { collectFocusedElement } from './collectors/focusCollector'
import { collectForms, collectInputs } from './collectors/formCollector'
import { collectHeadings } from './collectors/headingCollector'
import { collectLinks } from './collectors/linkCollector'
import { collectPage } from './collectors/pageCollector'
import { collectSelectedText } from './collectors/selectionCollector'
import { collectViewport } from './collectors/viewportCollector'

export function getBrowserContext(): BrowserContext {
  const { url, title } = collectPage()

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
    focusedElement: collectFocusedElement(),
    dialogs: collectDialogs(),
    timestamp: Date.now(),
  }
}
