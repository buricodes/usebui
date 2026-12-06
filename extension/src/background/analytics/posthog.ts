import { deviceOf } from '@/lib/device'
import { IS_DEVELOPMENT, POSTHOG_HOST, POSTHOG_KEY } from '@/lib/env'
import { hasConsent } from '@/services/consent/consent'
import type { AnalyticsEvent, AnalyticsProps } from '@/services/analytics/protocol'

import { signedInUserId } from '../clerkAuth'

const ANON_KEY = 'bui-analytics-anon'
const USER_KEY = 'bui-analytics-user'
const INSTALL_PENDING_KEY = 'bui-analytics-install-pending'
const USER_CHECK_MS = 5 * 60_000

let checkedUser: { id: string | null; at: number } | null = null
// One capture at a time, so two early events can't each make their own anonymous id or each send $identify.
let queue: Promise<unknown> = Promise.resolve()

function inOrder<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}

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

/** Who is signed in now, asked of Clerk at most every few minutes. */
async function currentUser(): Promise<string | null> {
  if (checkedUser && Date.now() - checkedUser.at < USER_CHECK_MS) return checkedUser.id
  const id = await signedInUserId()
  checkedUser = { id, at: Date.now() }
  return id
}

/** Follows sign in, sign out and switching accounts, so events never go to someone who left. */
async function linkUser(ids: Ids): Promise<string | undefined> {
  const user = await currentUser()
  if (user === (ids.user ?? null)) return ids.user
  if (!user) {
    await chrome.storage.local.remove(USER_KEY)
    return undefined
  }
  await chrome.storage.local.set({ [USER_KEY]: user })
  await send('$identify', user, { $anon_distinct_id: ids.anon })
  await send('signed_in', user)
  return user
}

/** Usage stats only start once the user agrees on the welcome page; agreeing is the first event. */
export function capture(event: AnalyticsEvent, props?: AnalyticsProps): Promise<void> {
  if (!POSTHOG_KEY) return Promise.resolve()
  return inOrder(async () => {
    if (event !== 'consent_agreed' && !(await hasConsent())) return
    const ids = await storedIds()
    const user = await linkUser(ids)
    const id = user ?? ids.anon
    if (event === 'consent_agreed') await sendPendingInstall(id)
    await send(event, id, props)
  })
}

export function noteInstallPending(): Promise<void> {
  return chrome.storage.local.set({ [INSTALL_PENDING_KEY]: true })
}

async function sendPendingInstall(id: string) {
  const stored = await chrome.storage.local.get(INSTALL_PENDING_KEY)
  if (!stored[INSTALL_PENDING_KEY]) return
  await chrome.storage.local.remove(INSTALL_PENDING_KEY)
  await send('extension_installed', id)
}

export function analyticsId(): Promise<string> {
  return inOrder(async () => {
    const ids = await storedIds()
    return ids.user ?? ids.anon
  })
}
