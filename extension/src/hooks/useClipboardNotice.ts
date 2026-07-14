import { useEffect, useState } from 'react'

const NOTICE_DURATION_MS = 2200

export function useClipboardNotice() {
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), NOTICE_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [notice])

  function copyToClipboard(value: string, emptyMessage: string, doneMessage: string) {
    if (!value) {
      setNotice(emptyMessage)
      return
    }

    navigator.clipboard
      .writeText(value)
      .then(() => setNotice(doneMessage))
      .catch(() => setNotice("Couldn't copy that — try again."))
  }

  return { notice, copyToClipboard }
}
