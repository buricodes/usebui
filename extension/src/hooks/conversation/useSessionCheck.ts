import { useEffect } from 'react'

import { hasSession } from '@/services/auth/authClient'

export function useSessionCheck(setSignedOut: (signedOut: boolean) => void) {
  useEffect(() => {
    let cancelled = false
    void hasSession().then((ok) => {
      if (!cancelled) setSignedOut(!ok)
    })
    return () => {
      cancelled = true
    }
  }, [setSignedOut])
}
