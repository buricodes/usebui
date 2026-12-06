import { BUI_CAPTURE_PAGE_MESSAGE } from '@/devtools/captureProtocol'
import { IS_DEVELOPMENT } from '@/lib/env'
import { listen } from '@/messaging'

import { capturePageToCorpus } from '../pageCapture'

export function registerDevtoolsHandlers() {
  if (!IS_DEVELOPMENT) return
  listen(BUI_CAPTURE_PAGE_MESSAGE, (message, sender) => capturePageToCorpus(message, sender.tab))
}
