import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createOffscreenVoiceService } from './OffscreenVoiceService'
import { BUI_MIC_START_MESSAGE } from './protocol'

const trySend = vi.hoisted(() => vi.fn())

vi.mock('@/messaging', () => ({
  listen: () => () => undefined,
  notify: () => undefined,
  trySend,
}))
vi.mock('@/services/speech', () => ({ playChime: async () => undefined }))

const getUserMedia = vi.fn()

function replyToStart(reply: unknown) {
  trySend.mockImplementation(async (message: { type: string }) =>
    message.type === BUI_MIC_START_MESSAGE ? reply : undefined,
  )
}

beforeEach(() => {
  trySend.mockReset()
  getUserMedia.mockReset()
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia },
    configurable: true,
  })
})

describe('createOffscreenVoiceService', () => {
  it('listens when the background starts the microphone', async () => {
    replyToStart({ ok: true })
    const voice = createOffscreenVoiceService()
    const states: string[] = []
    voice.onStateChange((state) => states.push(state))
    await voice.startListening()
    expect(states).toEqual(['listening'])
  })

  it('shows an error instead of asking this site for the microphone when nothing answers', async () => {
    replyToStart(undefined)
    const voice = createOffscreenVoiceService()
    const errors: string[] = []
    voice.onError((reason) => errors.push(reason))
    await voice.startListening()
    expect(errors).toEqual(['unknown'])
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('passes on the reason the background gives', async () => {
    replyToStart({ ok: false, reason: 'mic-blocked' })
    const voice = createOffscreenVoiceService()
    const errors: string[] = []
    voice.onError((reason) => errors.push(reason))
    await voice.startListening()
    expect(errors).toEqual(['mic-blocked'])
    expect(getUserMedia).not.toHaveBeenCalled()
  })
})
