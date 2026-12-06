import { deviceOf } from '@/lib/device'
import { IS_DEVELOPMENT, POSTHOG_HOST, POSTHOG_KEY } from '@/lib/env'
import type { AnalyticsEvent, AnalyticsProps } from '@/services/analytics/protocol'

import { signedInUserId } from '../clerkAuth'

const ANON_KEY = 'bui-analytics-anon'
const USER_KEY = 'bui-analytics-user'

type Ids = { anon: string; user?: string }

async function storedIds(): Promise<Ids> {
  const stored = await chrome.storage.local.get([ANON_KEY, USER_KEY])
  const anon = (stored[ANON_KEY] as string | undefined) ?? crypto.randomUUID()
  if (!stored[ANON_KEY]) await chrome.storage.local.set({ [ANON_KEY]: anon })
  return { anon, user: stored[USER_KEY] as string | undefined }
}

function baseProps(): AnalyticsProps {
  return {
    $lib: 'bui-extension',
    source: 'extension',
    app_version: chrome.runtime.getManifest().version,
    environment: IS_DEVELOPMENT ? 'development' : 'production',
    os: deviceOf(navigator.userAgent) ?? 'unknown',
  }
}

function send(event: string, distinctId: string, props: AnalyticsProps = {}): Promise<void> {
  const body = {
    api_key: POSTHOG_KEY,
    event,
    distinct_id: distinctId,
    properties: { ...baseProps(), ...props },
    timestamp: new Date().toISOString(),
  }
  return fetch(`${POSTHOG_HOST}/i/v0/e/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).then(
    () => undefined,
    () => undefined,
  )
}

async function linkUser(ids: Ids): Promise<string | undefined> {
  if (ids.user) return ids.user
  const user = await signedInUserId()
  if (!user) return undefined
  await chrome.storage.local.set({ [USER_KEY]: user })
  await send('$identify', user, { $anon_distinct_id: ids.anon })
  await send('signed_in', user)
  return user
}

export async function capture(event: AnalyticsEvent, props?: AnalyticsProps): Promise<void> {
  if (!POSTHOG_KEY) return
  const ids = await storedIds()
  const user = await linkUser(ids)
  await send(event, user ?? ids.anon, props)
}

export async function analyticsId(): Promise<string> {
  const ids = await storedIds()
  return ids.user ?? ids.anon
}
