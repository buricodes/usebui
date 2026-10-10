import { useEffect, useState } from 'react'

import { loadProfile } from '@/services/auth/authClient'
import type { SignedInProfile } from '@/services/auth/protocol'

export function useSignedInProfile(): SignedInProfile | null {
  const [profile, setProfile] = useState<SignedInProfile | null>(null)

  useEffect(() => {
    let cancelled = false
    void loadProfile().then((loaded) => {
      if (!cancelled) setProfile(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return profile
}
