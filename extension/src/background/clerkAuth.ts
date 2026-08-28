import { createClerkClient } from '@clerk/chrome-extension/client'

import { pushDebugLogs } from '@/lib/debugLog'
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

export function warmClerkClient(): void {
  if (CLERK_PUBLISHABLE_KEY) getClerkClient()
}

export async function hasClerkSession(): Promise<boolean> {
  if (!CLERK_PUBLISHABLE_KEY) return false

  try {
    const clerk = await getClerkClient()
    return !!clerk.session
  } catch (error) {
    pushDebugLogs([
      `[clerk] failed to check session: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return false
  }
}

export async function getClerkSessionToken(): Promise<string | null> {
  if (!CLERK_PUBLISHABLE_KEY) return null

  try {
    const clerk = await getClerkClient()
    if (!clerk.session) return null
    return await clerk.session.getToken()
  } catch (error) {
    pushDebugLogs([
      `[clerk] failed to get session token: ${error instanceof Error ? error.message : String(error)}`,
    ])
    return null
  }
}

export async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = await getClerkSessionToken()
  if (token) {
    pushDebugLogs(['[auth] sending real Clerk session token'])
    return { Authorization: `Bearer ${token}` }
  }

  pushDebugLogs(['[auth] no Clerk session, request will be unauthenticated'])
  return {}
}
