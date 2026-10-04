import type { PageSnapshot } from '@/types/discovery'
import { LOCAL_STORAGE_KEYS } from '@/const/storage'

export type AcquisitionMode = 'fetch' | 'tab'

const STORAGE_KEY = LOCAL_STORAGE_KEYS.discoveryAcquisitionModes
const MODE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MIN_STATIC_LINKS = 5
const MIN_STATIC_LINK_SHARE = 0.3

type StoredModes = Record<string, { mode: AcquisitionMode; decidedAt: number }>

async function loadModes(): Promise<StoredModes> {
  const stored = await chrome.storage.local.get(STORAGE_KEY)
  return (stored[STORAGE_KEY] as StoredModes | undefined) ?? {}
}

export async function rememberedMode(origin: string): Promise<AcquisitionMode | null> {
  const entry = (await loadModes())[origin]
  if (!entry || Date.now() - entry.decidedAt > MODE_TTL_MS) return null
  return entry.mode
}

export async function rememberMode(origin: string, mode: AcquisitionMode) {
  const modes = await loadModes()
  modes[origin] = { mode, decidedAt: Date.now() }
  await chrome.storage.local.set({ [STORAGE_KEY]: modes })
}

export function chooseMode(live: PageSnapshot, fetched: PageSnapshot | null): AcquisitionMode {
  if (!fetched) return 'tab'
  const needed = Math.max(MIN_STATIC_LINKS, live.links.length * MIN_STATIC_LINK_SHARE)
  return fetched.links.length >= needed ? 'fetch' : 'tab'
}
