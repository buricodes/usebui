import { BUI_OFFSCREEN_ENSURE_MESSAGE } from '@/offscreen/protocol'
import { listen } from '@/messaging'

const OFFSCREEN_URL = 'src/offscreen/index.html'

let creating: Promise<void> | null = null

export async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return
  creating ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.USER_MEDIA],
      justification: 'Listen to and speak with the user on any page, across page changes',
    })
    .finally(() => {
      creating = null
    })
  await creating
}

export async function reopenOffscreen() {
  await chrome.offscreen.closeDocument().catch(() => undefined)
  await ensureOffscreen()
}

export function registerOffscreenHandler() {
  listen(BUI_OFFSCREEN_ENSURE_MESSAGE, () =>
    ensureOffscreen().then(
      () => ({ ok: true }),
      () => ({ ok: false }),
    ),
  )
}
