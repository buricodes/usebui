import { useEffect, useState } from 'react'

import { LOCAL_STORAGE_KEYS } from '@/const/storage'
import { describeException } from '@/lib/backendError'
import { giveConsent, hasConsent } from '@/services/consent/consent'
import { micPermission, micSettingsUrl } from '@/services/voice/micPermission'

import { Disclosure, HowToUse } from './Welcome'

type GrantStep = 'checking' | 'ask' | 'allowed' | 'blocked'

const GRANT_HASH = '#microphone'
const GRANTED_BEFORE_KEY = LOCAL_STORAGE_KEYS.micGrantedBefore
const IS_BRAVE = 'brave' in navigator
const KEEP_IT = IS_BRAVE
  ? 'set "Remember my decision" to "Forever", then press Allow'
  : 'choose "Allow while visiting the site"'
const FIRST_ASK = `Press the button below. When your browser asks, ${KEEP_IT}. Otherwise Bui has to ask again every time.`
const ASK_AGAIN = `Your browser forgot the microphone permission, because it was only allowed for a while. Press the button below, and this time ${KEEP_IT}.`

async function grantedBefore(): Promise<boolean> {
  const stored = await chrome.storage.local.get(GRANTED_BEFORE_KEY).catch(() => ({}))
  return (stored as Record<string, unknown>)[GRANTED_BEFORE_KEY] === true
}

async function closeThisTab() {
  const tab = await chrome.tabs.getCurrent()
  if (tab?.id !== undefined) await chrome.tabs.remove(tab.id)
}

async function openMicSettings(): Promise<boolean> {
  try {
    await chrome.tabs.create({ url: micSettingsUrl() })
    return true
  } catch {
    return false
  }
}

async function requestMicrophone(): Promise<string | null> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    stream.getTracks().forEach((track) => track.stop())
    await chrome.storage.local.set({ [GRANTED_BEFORE_KEY]: true })
    return null
  } catch (error) {
    return describeException(error)
  }
}

async function currentStep(): Promise<GrantStep> {
  const state = await micPermission()
  if (state === 'granted') return 'allowed'
  if (state === 'denied') return 'blocked'
  return 'ask'
}

function BlockedHelp() {
  const [settingsFailed, setSettingsFailed] = useState(false)

  function open() {
    void openMicSettings().then((opened) => setSettingsFailed(!opened))
  }

  return (
    <>
      <p>
        Your browser is blocking the microphone for Bui. Open its settings and set Microphone to
        Allow, then come back and talk to Bui.
      </p>
      <button className="rounded-md bg-black px-3 py-1.5 text-white" onClick={open}>
        Open microphone settings
      </button>
      {settingsFailed && (
        <p className="break-all">Copy this into the address bar: {micSettingsUrl()}</p>
      )}
    </>
  )
}

function MicrophoneGrant() {
  const [step, setStep] = useState<GrantStep>('checking')
  const [hint, setHint] = useState(FIRST_ASK)
  const [error, setError] = useState('')

  async function ask() {
    const failure = await requestMicrophone()
    setError(failure ?? '')
    setStep(await currentStep())
  }

  useEffect(() => {
    void (async () => {
      setHint((await grantedBefore()) ? ASK_AGAIN : FIRST_ASK)
      setStep(await currentStep())
    })()
  }, [])

  const asked = window.location.hash === GRANT_HASH
  const place = asked
    ? 'top-6 rounded-xl border border-black/10 bg-white p-5 text-base shadow-lg'
    : 'bottom-6 text-sm'

  return (
    <div
      className={`fixed left-1/2 flex w-[min(560px,90vw)] -translate-x-1/2 flex-col items-center gap-3 text-center ${place}`}
    >
      {step === 'ask' && (
        <>
          <p className={asked ? 'font-medium' : ''}>{hint}</p>
          <button className="rounded-md bg-black px-3 py-1.5 text-white" onClick={() => void ask()}>
            Allow microphone
          </button>
        </>
      )}
      {step === 'allowed' && (
        <>
          <p>Bui can use the microphone. Go back to your page and talk to Bui.</p>
          <button
            className="rounded-md bg-black px-3 py-1.5 text-white"
            onClick={() => void closeThisTab()}
          >
            Back to my page
          </button>
        </>
      )}
      {step === 'blocked' && <BlockedHelp />}
      {error && step !== 'allowed' && <p>Microphone not allowed: {error}</p>}
    </div>
  )
}

export function Options() {
  const [agreed, setAgreed] = useState<boolean | null>(null)

  useEffect(() => {
    void hasConsent().then(setAgreed)
  }, [])

  function agree() {
    void giveConsent().then(() => setAgreed(true))
  }

  return (
    <>
      <main className="mx-auto flex w-[min(560px,90vw)] flex-col gap-8 pt-16 pb-40">
        <header className="flex items-center gap-3">
          <img src="/icons/icon-48.png" alt="" className="h-10 w-10" />
          <h1 className="text-lg font-semibold">Welcome to Bui</h1>
        </header>
        {agreed === false && <Disclosure onAgree={agree} />}
        {agreed && <HowToUse />}
      </main>
      {agreed && <MicrophoneGrant />}
    </>
  )
}
