import { describe, expect, it } from 'vitest'

import { dialectFor } from './listenDialects'

describe('dialectFor', () => {
  it('reads only final Deepgram results and fails on an error', () => {
    const deepgram = dialectFor('deepgram')!
    const result = (transcript: string, isFinal: boolean) => ({
      type: 'Results',
      is_final: isFinal,
      channel: { alternatives: [{ transcript }] },
    })
    expect(deepgram.read(result('hey bui', true))).toEqual({ text: 'hey bui' })
    expect(deepgram.read(result('hey b', false))).toEqual({})
    expect(deepgram.read({ type: 'Metadata' })).toEqual({})
    expect(deepgram.read({ type: 'Error' })).toEqual({ failed: true })
  })

  it('sends Deepgram raw audio and ends it with CloseStream', () => {
    const deepgram = dialectFor('deepgram')!
    const pcm = new Int16Array(4).buffer
    expect(deepgram.audio(pcm)).toBe(pcm)
    expect(deepgram.closing()).toEqual([JSON.stringify({ type: 'CloseStream' })])
  })

  it('finishes ElevenLabs on its committed transcript', () => {
    const scribe = dialectFor('elevenlabs')!
    expect(scribe.read({ message_type: 'committed_transcript', text: 'hey bui' })).toEqual({
      text: 'hey bui',
      done: true,
    })
    expect(scribe.read({ message_type: 'partial_transcript', text: 'hey' })).toEqual({})
    expect(scribe.read({ message_type: 'auth_error' })).toEqual({ failed: true })
    expect(JSON.parse(scribe.closing()[0] as string)).toMatchObject({ commit: true })
  })

  it('has no way to listen through a service that cannot hear', () => {
    expect(dialectFor('anthropic')).toBeUndefined()
  })
})
