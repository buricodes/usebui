import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { captionSeconds, createVoice, spokenSeconds } from './sayQueue'
import type { StreamPart, VoiceDeps } from './sayQueue'

function setup() {
  const played: string[] = []
  const stopped: string[] = []
  const speaking: boolean[] = []
  const captions: string[] = []
  const deps: VoiceDeps = {
    play: async (key) => {
      played.push(key)
      return 2
    },
    stop: (key) => stopped.push(key),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    onSpeaking: ({ on }) => speaking.push(on),
    onCaption: (text) => captions.push(text),
  }
  return { voice: createVoice(deps), played, stopped, speaking, captions }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('createVoice', () => {
  it('writes only the jot while a line plays, and nothing without one', async () => {
    const { voice, captions } = setup()
    voice.audio('0:0', 'A')
    void voice.speak('0:0', '')
    await vi.runAllTimersAsync()
    voice.audio('0:1', 'B')
    void voice.speak('0:1', '£449.99, 2 year warranty')
    await vi.runAllTimersAsync()
    expect(captions).toEqual(['£449.99, 2 year warranty'])
  })

  it('stops a clip that was still starting when Bui was hushed', async () => {
    const { voice, stopped, speaking, captions } = setup()
    voice.audio('0:0', 'A')
    const spoken = voice.speak('0:0', 'Opening it')
    voice.interrupt()
    expect(await spoken).toBeNull()
    expect(stopped).toEqual(['0:0'])
    expect(speaking).toEqual([])
    expect(captions).toEqual([])
  })

  it('never plays when muted', async () => {
    const played: string[] = []
    const voice = createVoice({
      play: async (key) => (played.push(key), 2),
      stop: () => undefined,
      wait: async () => undefined,
      onSpeaking: () => undefined,
      onCaption: () => undefined,
      muted: true,
    })
    voice.audio('0:0', 'A')
    expect(await voice.speak('0:0', 'Hello')).toBeNull()
    expect(played).toEqual([])
  })

  it('speaks a line with its caption and is busy until the clip ends', async () => {
    const { voice, speaking, captions } = setup()
    voice.audio('0:0', 'A')
    expect(await voice.speak('0:0', 'Opening it')).toBe(2)
    expect(captions).toEqual(['Opening it'])
    let idle = false
    void voice.idle().then(() => (idle = true))
    await vi.advanceTimersByTimeAsync(1999)
    expect(idle).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(idle).toBe(true)
    expect(speaking).toEqual([true, false])
  })

  it('waits a while for audio, then gives up', async () => {
    const { voice } = setup()
    const early = voice.arrived('0:1', 1200)
    voice.audio('0:1', 'B')
    expect(await early).toBe('B')
    const never = voice.arrived('0:2', 1200)
    await vi.advanceTimersByTimeAsync(1200)
    expect(await never).toBeNull()
  })

  it('plays a late line only when nothing newer is waiting', async () => {
    const { voice, played, captions } = setup()
    voice.caption('0:0', 'First', () => true)
    voice.caption('0:1', 'Second', () => false)
    voice.audio('0:1', 'B')
    voice.audio('0:0', 'A')
    await vi.advanceTimersByTimeAsync(0)
    expect(played).toEqual(['0:0'])
    expect(captions).toEqual(['First', 'Second', 'First'])
  })

  it('stops the playing clip and frees anyone waiting', async () => {
    const { voice, stopped } = setup()
    voice.audio('0:0', 'A')
    await voice.speak('0:0', 'Hi')
    const waiting = voice.arrived('0:1', 5000)
    voice.stop()
    expect(await waiting).toBeNull()
    await expect(voice.idle()).resolves.toBeUndefined()
    expect(stopped).toEqual(['0:0'])
  })
})

describe('createVoice for helpers', () => {
  it('stays silent and does not wait for audio when muted', async () => {
    const captions: string[] = []
    const voice = createVoice({
      play: async () => 1,
      stop: () => undefined,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      onSpeaking: () => undefined,
      onCaption: (text) => captions.push(text),
      muted: true,
    })
    expect(await voice.arrived('0:0', 1200)).toBeNull()
    voice.caption('0:0', 'Hi', () => true)
    expect(captions).toEqual([])
  })

  it('keeps captions up long enough to read', () => {
    expect(captionSeconds('Hi')).toBe(1.5)
    expect(captionSeconds('x'.repeat(300))).toBe(8)
  })

  it('ends speaking when the player says the clip ended, before the timer', async () => {
    const { voice, speaking } = setup()
    voice.audio('0:0', 'A')
    await voice.speak('0:0', 'Hi')
    voice.clipEnded('0:0')
    await vi.advanceTimersByTimeAsync(0)
    expect(speaking).toEqual([true, false])
  })

  it('ends speaking on interrupt', async () => {
    const { voice, speaking } = setup()
    voice.audio('0:0', 'A')
    await voice.speak('0:0', 'Hi')
    voice.interrupt()
    expect(speaking).toEqual([true, false])
  })
})

describe('createVoice for streamed lines', () => {
  const part = (b64: string, last = false): StreamPart => ({ b64, sampleRate: 24000, last })

  function streaming() {
    const started: { key: string; parts: string[] }[] = []
    const appended: string[] = []
    let release: (ok: boolean) => void = () => undefined
    const base = setup()
    const voice = createVoice({
      play: async () => 2,
      playStream: (key, parts) => {
        started.push({ key, parts: parts.map((p) => p.b64) })
        return new Promise((resolve) => (release = resolve))
      },
      appendStream: (_key, parts) => appended.push(...parts.map((p) => p.b64 || 'end')),
      stop: () => undefined,
      wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      onSpeaking: () => undefined,
      onCaption: () => undefined,
    })
    return { ...base, voice, started, appended, release: (ok: boolean) => release(ok) }
  }

  it('counts the first part as the line arriving and plays parts as they come', async () => {
    const { voice, started, appended, release } = streaming()
    const arrived = voice.arrived('0:0', 1200)
    voice.part('0:0', part('a'))
    expect(await arrived).toBeTruthy()
    voice.part('0:0', part('b'))
    const spoken = voice.speak('0:0', '', 'x'.repeat(34))
    voice.part('0:0', part('c'))
    release(true)
    expect(await spoken).toBe(2)
    voice.part('0:0', part('d'))
    voice.part('0:0', part('', true))
    expect(started).toEqual([{ key: '0:0', parts: ['a', 'b'] }])
    expect(appended).toEqual(['c', 'd', 'end'])
  })

  it('stays busy until the player reports the end, not just the guessed length', async () => {
    const { voice, release } = streaming()
    voice.part('0:0', part('a'))
    const spoken = voice.speak('0:0', '', 'x'.repeat(17))
    release(true)
    await spoken
    let idle = false
    void voice.idle().then(() => (idle = true))
    await vi.advanceTimersByTimeAsync(3000)
    expect(idle).toBe(false)
    voice.clipEnded('0:0')
    await vi.advanceTimersByTimeAsync(0)
    expect(idle).toBe(true)
  })

  it('treats a stream the player cannot start as silent', async () => {
    const { voice, release } = streaming()
    voice.part('0:0', part('a'))
    const spoken = voice.speak('0:0', 'Hi')
    release(false)
    expect(await spoken).toBeNull()
  })

  it('guesses a spoken length from the words', () => {
    expect(spokenSeconds('Hi')).toBe(1)
    expect(spokenSeconds('x'.repeat(170))).toBe(10)
  })
})
