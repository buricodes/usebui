import { useEffect, useState } from 'react'

import { PlaceholderPage } from '@/components/PlaceholderPage'
import { describeException } from '@/lib/backendError'
import { LOCAL_STORAGE_KEYS } from '@/const/storage'

const GRANT_HASH = '#microphone'
const GRANTED_BEFORE_KEY = LOCAL_STORAGE_KEYS.micGrantedBefore
const CLOSE_AFTER_GRANT_MS = 1500
const IS_BRAVE = 'brave' in navigator
const KEEP_IT = IS_BRAVE
  ? 'set "Remember my decision" to "forever", then press Allow'
  : 'choose "Allow while visiting the site"'
const FIRST_ASK = `When your browser asks, ${KEEP_IT}, so Bui never has to ask again.`
const ASK_AGAIN = `Your browser forgot the microphone permission, because it was only allowed for a while. This time ${KEEP_IT}.`

async function grantedBefore(): Promise<boolean> {
  const stored = await chrome.storage.local.get(GRANTED_BEFORE_KEY).catch(() => ({}))
  return (stored as Record<string, unknown>)[GRANTED_BEFORE_KEY] === true
}

async function closeThisTab() {
  const tab = await chrome.tabs.getCurrent()
  if (tab?.id !== undefined) await chrome.tabs.remove(tab.id)
}

async function requestMicrophone(returnToPage: boolean): Promise<string> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop())
    await chrome.storage.local.set({ [GRANTED_BEFORE_KEY]: true })
    if (!returnToPage) return 'Microphone allowed for Bui on every site.'
    setTimeout(() => void closeThisTab(), CLOSE_AFTER_GRANT_MS)
    return 'Microphone allowed. Taking you back to your page.'
  } catch (error) {
    return `Microphone not allowed: ${describeException(error)}`
  }
}

function MicrophoneGrant() {
  const [hint, setHint] = useState(FIRST_ASK)
  const [status, setStatus] = useState('')

  function allow() {
    void requestMicrophone(false).then(setStatus)
  }

  useEffect(() => {
    if (window.location.hash !== GRANT_HASH) return
    void grantedBefore()
      .then((before) => {
        setHint(before ? ASK_AGAIN : FIRST_ASK)
        return requestMicrophone(true)
      })
      .then(setStatus)
  }, [])

  return (
    <div className="fixed bottom-6 left-1/2 flex w-[min(560px,90vw)] -translate-x-1/2 flex-col items-center gap-2 text-center text-sm">
      <p>{hint}</p>
      <button className="rounded-md bg-black px-3 py-1.5 text-white" onClick={allow}>
        Allow microphone
      </button>
      {status && <p>{status}</p>}
    </div>
  )
}

export function Options() {
  return (
    <>
      <PlaceholderPage title="Options" />
      <MicrophoneGrant />
    </>
  )
}
