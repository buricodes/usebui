import { LOCAL_STORAGE_KEYS } from '@/const/storage'
import { trySend } from '@/messaging'

import { BUI_OPEN_WELCOME_MESSAGE } from './protocol'

const CONSENT_KEY = LOCAL_STORAGE_KEYS.dataConsent

export async function hasConsent(): Promise<boolean> {
  const stored = await chrome.storage.local.get(CONSENT_KEY).catch(() => ({}))
  return (stored as Record<string, unknown>)[CONSENT_KEY] === true
}

export async function giveConsent(): Promise<void> {
  await chrome.storage.local.set({ [CONSENT_KEY]: true })
}

export function openWelcomePage(): void {
  void trySend({ type: BUI_OPEN_WELCOME_MESSAGE })
}

export function withConsent(run: () => void | Promise<void>): () => void {
  return () => {
    void hasConsent().then((agreed) => {
      if (agreed) return void run()
      openWelcomePage()
    })
  }
}
