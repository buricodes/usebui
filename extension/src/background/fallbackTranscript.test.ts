import { beforeEach, describe, expect, it, vi } from 'vitest'

import { withTranscript } from './fallbackTranscript'

const backendJson = vi.hoisted(() => vi.fn())
vi.mock('./backendFetch', () => ({ backendJson }))

const recording = { audio: 'AAAA', contentType: 'audio/webm' }

describe('withTranscript', () => {
  beforeEach(() => backendJson.mockReset())

  it('keeps the live transcript and calls nothing', async () => {
    const live = { ...recording, transcript: 'explain this section' }
    expect(await withTranscript(live)).toBe(live)
    expect(backendJson).not.toHaveBeenCalled()
  })

  it('transcribes the recording when live transcription gave nothing', async () => {
    backendJson.mockResolvedValue({ ok: true, data: { transcript: ' explain this section ' } })
    const result = await withTranscript(recording)
    expect(backendJson).toHaveBeenCalledWith('/api/v1/stt', { json: recording })
    expect(result?.transcript).toBe('explain this section')
  })

  it('hands the recording on unchanged when the fallback fails', async () => {
    backendJson.mockResolvedValue({ ok: false, error: { reason: 'network' } })
    expect(await withTranscript(recording)).toBe(recording)
  })
})
