import { clamp } from '@/lib/geometry'

type Speaking = { on: boolean; key: string; durationMs?: number }

export type StreamPart = { b64: string; sampleRate: number; last: boolean }

export type VoiceDeps = {
  play: (key: string, b64: string) => Promise<number | null>
  playStream?: (key: string, parts: StreamPart[]) => Promise<boolean>
  appendStream?: (key: string, parts: StreamPart[]) => void
  stop: (key: string) => void
  wait: (ms: number) => Promise<void>
  onSpeaking: (speaking: Speaking) => void
  onCaption: (text: string, seconds: number) => void
  muted?: boolean
}

const CHARS_PER_SECOND = 15
const MIN_CAPTION_S = 1.5
const MAX_CAPTION_S = 8
const SPOKEN_CHARS_PER_SECOND = 17
const MIN_SPOKEN_S = 1
const STREAMED = 'stream'

export function spokenSeconds(text: string): number {
  return Math.max(MIN_SPOKEN_S, text.length / SPOKEN_CHARS_PER_SECOND)
}

function streamCapSeconds(guessS: number): number {
  return guessS * 2 + 3
}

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

type Stream = { parts: StreamPart[]; live: boolean }

function createStreamStore(deps: VoiceDeps) {
  const streams = new Map<string, Stream>()

  async function start(key: string, guessS: number): Promise<number | null> {
    const stream = streams.get(key)
    if (!stream) return null
    const ok = await deps.playStream?.(key, stream.parts.splice(0))
    if (!ok) return null
    stream.live = true
    if (stream.parts.length > 0) deps.appendStream?.(key, stream.parts.splice(0))
    return guessS
  }

  function receive(key: string, part: StreamPart): boolean {
    const stream = streams.get(key) ?? { parts: [], live: false }
    streams.set(key, stream)
    if (stream.live) deps.appendStream?.(key, [part])
    else stream.parts.push(part)
    if (part.last && stream.live) streams.delete(key)
    return !stream.live
  }

  return { start, receive, clear: () => streams.clear() }
}

function createPlaybackTracker(deps: VoiceDeps) {
  let playing: string | null = null
  let idle: Promise<void> = Promise.resolve()
  const endings = new Map<string, () => void>()

  function finish(key: string) {
    if (playing !== key) return
    playing = null
    deps.onSpeaking({ on: false, key })
  }

  return {
    begin(key: string, durationS: number, capS: number) {
      playing = key
      deps.onSpeaking({ on: true, key, durationMs: Math.round(durationS * 1000) })
      const playback = playbackOf(deps, capS)
      idle = playback.done.then(() => finish(key))
      endings.set(key, playback.ended)
    },
    current: () => playing,
    idle: () => idle,
    ended(key: string) {
      endings.get(key)?.()
      endings.delete(key)
    },
    reset(): string | null {
      const was = playing
      playing = null
      idle = Promise.resolve()
      endings.clear()
      return was
    },
  }
}

export function createVoice(deps: VoiceDeps) {
  const clips = createClipStore(deps.wait)
  const streams = createStreamStore(deps)
  const tracker = createPlaybackTracker(deps)
  const late = new Map<string, { text: string; canPlay: () => boolean }>()
  const gate = createStartGate()
  let stopped = false

  function startOf(key: string, b64: string, spoken: string) {
    if (b64 === STREAMED) return () => streams.start(key, spokenSeconds(spoken))
    return () => deps.play(key, b64)
  }

  async function speak(key: string, jot: string, spoken = jot): Promise<number | null> {
    const b64 = clips.get(key)
    if (deps.muted || stopped) return null
    const streamed = b64 === STREAMED
    const { durationS, current } = b64 ? await gate.start(key, startOf(key, b64, spoken)) : SILENT
    if (stopped || !current) {
      if (durationS !== null) deps.stop(key)
      return null
    }
    clips.forget(key)
    if (jot) deps.onCaption(jot, durationS ?? captionSeconds(jot))
    if (durationS === null) return null
    tracker.begin(key, durationS, streamed ? streamCapSeconds(durationS) : durationS)
    return durationS
  }

  function playLate(key: string) {
    const waiting = late.get(key)
    late.delete(key)
    const blocked = stopped || tracker.current() !== null || gate.busy()
    if (!waiting || blocked || !waiting.canPlay()) return
    void speak(key, waiting.text)
  }

  function interrupt() {
    gate.reset()
    const was = tracker.reset()
    if (was) deps.stop(was)
    clips.release()
    streams.clear()
    late.clear()
    if (was) deps.onSpeaking({ on: false, key: was })
  }

  return {
    audio(key: string, b64: string) {
      clips.set(key, b64)
      playLate(key)
    },
    part(key: string, part: StreamPart) {
      if (stopped || !streams.receive(key, part) || clips.get(key) !== undefined) return
      clips.set(key, STREAMED)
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
    idle: () => tracker.idle(),
    interrupt,
    clipEnded: (key: string) => tracker.ended(key),
    stop() {
      stopped = true
      interrupt()
    },
  }
}

export type Voice = ReturnType<typeof createVoice>
