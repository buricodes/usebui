import { createClerkClient } from '@clerk/chrome-extension/client'

import { CLERK_PUBLISHABLE_KEY, CLERK_SYNC_HOST } from '@/lib/env'

function createBackgroundClerkClient() {
  return createClerkClient({
    publishableKey: CLERK_PUBLISHABLE_KEY,
    syncHost: CLERK_SYNC_HOST,
    background: true,
  })
}

let clerkClientPromise: ReturnType<typeof createBackgroundClerkClient> | null = null

function getClerkClient() {
  if (!clerkClientPromise) clerkClientPromise = createBackgroundClerkClient()
  return clerkClientPromise
}

function invalidateClerkClient(): void {
  clerkClientPromise = null
}

export function warmClerkClient(): void {
  if (CLERK_PUBLISHABLE_KEY) void getClerkClient()
}

const CLERK_READY_TIMEOUT_MS = 15000
const CLERK_TIMED_OUT = Symbol('clerk-timed-out')

function withClerkTimeout<T>(promise: Promise<T>): Promise<T | typeof CLERK_TIMED_OUT> {
  return Promise.race([
    promise,
    new Promise<typeof CLERK_TIMED_OUT>((resolve) =>
      setTimeout(() => resolve(CLERK_TIMED_OUT), CLERK_READY_TIMEOUT_MS),
    ),
  ])
}

async function readySessionClerk() {
  const clerk = await withClerkTimeout(getClerkClient())
  if (clerk === CLERK_TIMED_OUT) {
    return null
  }
  return clerk
}

export async function hasClerkSession(): Promise<boolean> {
  if (!CLERK_PUBLISHABLE_KEY) return false

  try {
    let clerk = await readySessionClerk()
    if (clerk?.session) return true

    invalidateClerkClient()
    clerk = await readySessionClerk()
    return !!clerk?.session
  } catch {
    invalidateClerkClient()
    return false
  }
}

async function getClerkSessionToken(): Promise<string | null> {
  if (!CLERK_PUBLISHABLE_KEY) return null

  try {
    let clerk = await readySessionClerk()
    if (!clerk?.session) {
      invalidateClerkClient()
      clerk = await readySessionClerk()
    }
    if (!clerk?.session) return null
    return await clerk.session.getToken()
  } catch {
    invalidateClerkClient()
    return null
  }
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getClerkSessionToken()
  if (token) {
    return { Authorization: `Bearer ${token}` }
  }

  return {}
}
