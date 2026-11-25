import { clamp } from '@/lib/geometry'

type Speaking = { on: boolean; key: string; durationMs?: number }

export type VoiceDeps = {
  play: (key: string, b64: string) => Promise<number | null>
  stop: (key: string) => void
  wait: (ms: number) => Promise<void>
  onSpeaking: (speaking: Speaking) => void
  onCaption: (text: string, seconds: number) => void
  muted?: boolean
}

const CHARS_PER_SECOND = 15
const MIN_CAPTION_S = 1.5
const MAX_CAPTION_S = 8

export function captionSeconds(text: string): number {
  return clamp(text.length / CHARS_PER_SECOND, MIN_CAPTION_S, MAX_CAPTION_S)
}

export function sayKey(round: number, index: number): string {
  return `${round}:${index}`
}

function createClipStore(wait: (ms: number) => Promise<void>) {
  const clips = new Map<string, string>()
  const waiters = new Map<string, (b64: string | null) => void>()
  return {
    get: (key: string) => clips.get(key),
    forget: (key: string) => clips.delete(key),
    set(key: string, b64: string) {
      clips.set(key, b64)
      waiters.get(key)?.(b64)
      waiters.delete(key)
    },
    arrived(key: string, withinMs: number): Promise<string | null> {
      const known = clips.get(key)
      if (known || withinMs <= 0) return Promise.resolve(known ?? null)
      return new Promise((resolve) => {
        waiters.set(key, resolve)
        void wait(withinMs).then(() => {
          if (waiters.get(key) === resolve) waiters.delete(key)
          resolve(clips.get(key) ?? null)
        })
      })
    },
    release() {
      waiters.forEach((resolve) => resolve(null))
      waiters.clear()
    },
  }
}

function createStartGate() {
  let generation = 0
  let starting: string | null = null
  return {
    busy: () => starting !== null,
    async start(key: string, play: () => Promise<number | null>) {
      const started = generation
      starting = key
      const durationS = await play()
      if (starting === key) starting = null
      return { durationS, current: started === generation }
    },
    reset() {
      generation += 1
      starting = null
    },
  }
}

function playbackOf(deps: VoiceDeps, durationS: number) {
  let ended = () => {}
  const done = Promise.race([
    deps.wait(durationS * 1000),
    new Promise<void>((resolve) => (ended = resolve)),
  ])
  return { done, ended }
}

const SILENT = { durationS: null, current: true }

export function createVoice(deps: VoiceDeps) {
  const clips = createClipStore(deps.wait)
  const late = new Map<string, { text: string; canPlay: () => boolean }>()
  let idle: Promise<void> = Promise.resolve()
  const gate = createStartGate()
  let playing: string | null = null
  let stopped = false
  const endings = new Map<string, () => void>()

  function finish(key: string) {
    if (playing !== key) return
    playing = null
    deps.onSpeaking({ on: false, key })
  }

  async function speak(key: string, jot: string): Promise<number | null> {
    const b64 = clips.get(key)
    if (deps.muted || stopped) return null
    const { durationS, current } = b64 ? await gate.start(key, () => deps.play(key, b64)) : SILENT
    if (stopped || !current) {
      if (durationS !== null) deps.stop(key)
      return null
    }
    clips.forget(key)
    if (jot) deps.onCaption(jot, durationS ?? captionSeconds(jot))
    if (durationS === null) return null
    playing = key
    deps.onSpeaking({ on: true, key, durationMs: Math.round(durationS * 1000) })
    const playback = playbackOf(deps, durationS)
    idle = playback.done.then(() => finish(key))
    endings.set(key, playback.ended)
    return durationS
  }

  function playLate(key: string) {
    const waiting = late.get(key)
    late.delete(key)
    if (!waiting || stopped || playing !== null || gate.busy() || !waiting.canPlay()) return
    void speak(key, waiting.text)
  }

  function interrupt() {
    gate.reset()
    const was = playing
    if (was) deps.stop(was)
    playing = null
    idle = Promise.resolve()
    clips.release()
    late.clear()
    endings.clear()
    if (was) deps.onSpeaking({ on: false, key: was })
  }

  return {
    audio(key: string, b64: string) {
      clips.set(key, b64)
      playLate(key)
    },
    arrived: (key: string, withinMs: number): Promise<string | null> =>
      deps.muted ? Promise.resolve(null) : clips.arrived(key, stopped ? 0 : withinMs),
    speak,
    caption(key: string, text: string, canPlay: () => boolean) {
      if (deps.muted) return
      deps.onCaption(text, captionSeconds(text))
      late.set(key, { text, canPlay })
    },
    idle: () => idle,
    interrupt,
    clipEnded(key: string) {
      endings.get(key)?.()
      endings.delete(key)
    },
    stop() {
      stopped = true
      interrupt()
    },
  }
}

export type Voice = ReturnType<typeof createVoice>
