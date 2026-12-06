import { createClerkClient } from '@clerk/chrome-extension/client'

import { CLERK_PUBLISHABLE_KEY, CLERK_SYNC_HOST } from '@/lib/env'
import { TIMED_OUT, withTimeout } from '@/lib/timing'
import type { SignedInProfile } from '@/services/auth/protocol'

function createBackgroundClerkClient() {
  return createClerkClient({
    publishableKey: CLERK_PUBLISHABLE_KEY,
    syncHost: CLERK_SYNC_HOST,
    background: true,
  })
}

let clerkClientPromise: ReturnType<typeof createBackgroundClerkClient> | null = null
let heldToken: { token: string; expiresAt: number } | null = null

const TOKEN_REUSE_MARGIN_MS = 15_000

export function tokenExpiry(token: string): number {
  try {
    const payload = token.split('.')[1] ?? ''
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      exp?: unknown
    }
    return typeof claims.exp === 'number' ? claims.exp * 1000 : 0
  } catch {
    return 0
  }
}

function reusableToken(): string | null {
  if (!heldToken || heldToken.expiresAt - Date.now() < TOKEN_REUSE_MARGIN_MS) return null
  return heldToken.token
}

function holdToken(token: string | null): string | null {
  heldToken = token ? { token, expiresAt: tokenExpiry(token) } : null
  return token
}

function getClerkClient() {
  if (!clerkClientPromise) clerkClientPromise = createBackgroundClerkClient()
  return clerkClientPromise
}

function invalidateClerkClient(): void {
  clerkClientPromise = null
  heldToken = null
}

export function warmClerkClient(): void {
  if (CLERK_PUBLISHABLE_KEY) void getClerkClient()
}

const CLERK_READY_TIMEOUT_MS = 15000

async function readySessionClerk() {
  const clerk = await withTimeout(getClerkClient(), CLERK_READY_TIMEOUT_MS)
  if (clerk === TIMED_OUT) {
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
    if (!clerk?.session) heldToken = null
    return !!clerk?.session
  } catch {
    invalidateClerkClient()
    return false
  }
}

async function getClerkSessionToken(): Promise<string | null> {
  if (!CLERK_PUBLISHABLE_KEY) return null
  const reusable = reusableToken()
  if (reusable) return reusable

  try {
    let clerk = await readySessionClerk()
    if (!clerk?.session) {
      invalidateClerkClient()
      clerk = await readySessionClerk()
    }
    if (!clerk?.session) return holdToken(null)
    return holdToken(await clerk.session.getToken())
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

export async function getSignedInProfile(): Promise<SignedInProfile | null> {
  if (!CLERK_PUBLISHABLE_KEY) return null
  try {
    const user = (await readySessionClerk())?.user
    if (!user) return null
    const email = user.primaryEmailAddress?.emailAddress
    const name = user.fullName || user.firstName || user.username || email || 'You'
    return { name, email, imageUrl: user.hasImage ? user.imageUrl : undefined }
  } catch {
    return null
  }
}

export async function signedInUserId(): Promise<string | null> {
  if (!CLERK_PUBLISHABLE_KEY) return null
  try {
    return (await readySessionClerk())?.user?.id ?? null
  } catch {
    return null
  }
}
