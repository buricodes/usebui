import { describe, expect, it, vi } from 'vitest'

import type { TurnEventMessage } from '@/services/turn/protocol'
import type { SpeechItem } from '@/services/speech'
import type { ConversationMemory } from '@/session/conversationMemory'

import { createTurnSession } from './turnSession'
import type { PendingSpeech, TurnSessionDeps } from './turnSession'

function setup(overrides: Partial<TurnSessionDeps> = {}) {
  const pending: PendingSpeech = { replyText: '', unsaid: [], finished: false }
  const clips: SpeechItem[] = []
  const saved: ConversationMemory[] = []
  const calls: string[] = []
  const deps: TurnSessionDeps = {
    turnId: 't1',
    memory: null,
    isActive: () => true,
    pendingSpeech: () => pending,
    enqueueClip: (item) => clips.push(item),
    stopAllAudio: () => calls.push('stopAllAudio'),
    setAwaitingSpeech: (waiting) => calls.push(`awaiting:${waiting}`),
    setSpeaking: (speaking) => calls.push(`speaking:${speaking}`),
    setThinking: (thinking) => calls.push(`thinking:${thinking}`),
    finishVoice: (error) => calls.push(`finishVoice:${error?.reason ?? 'ok'}`),
    stageBlock: (block) => calls.push(`stage:${block.id}`),
    revealBlock: (id) => calls.push(`reveal:${id}`),
    showError: (error, unspoken) => calls.push(`error:${error.stage ?? ''}:${unspoken ?? ''}`),
    setUnspokenText: (text) => calls.push(`unspoken:${text}`),
    failTurn: (error) => calls.push(`failTurn:${error.reason}`),
    onUnauthorized: () => calls.push('unauthorized'),
    onAction: vi.fn(),
    resolveJob: (job) => calls.push(`resolveJob:${job?.jobId ?? 'none'}`),
    memoryStore: {
      load: async () => null,
      save: async (memory) => {
        saved.push(memory)
      },
    },
    ...overrides,
  }
  const session = createTurnSession(deps)
  const stop = vi.fn()
  session.listenWith(stop)
  const send = (event: Omit<TurnEventMessage, 'type' | 'turnId'>) =>
    session.handle({ type: 'bui/turn-event-message', turnId: 't1', ...event } as TurnEventMessage)
  return { session, send, pending, clips, saved, calls, stop, deps }
}

describe('turn session', () => {
  it('tracks spoken sentences and marks them said when their audio ends', () => {
    const { send, pending, clips, calls } = setup()
    send({ event: 'reply.sentence', data: { index: 0, text: 'Hello there.' } })
    send({
      event: 'audio.chunk',
      data: { sentenceIndex: 0, seq: 0, mime: 'audio/mpeg', b64: 'QQ==' },
    })
    expect(pending.replyText).toBe('Hello there.')
    expect(pending.unsaid).toEqual([{ id: 't1-sentence-0', text: 'Hello there.' }])

    clips[0]!.onStart?.()
    expect(calls).toEqual(['awaiting:false', 'speaking:true'])
    clips[0]!.onEnd?.()
    expect(pending.unsaid).toEqual([])
  })

  it('stops speaking only after the stream is done and every clip has ended', () => {
    const { send, clips, calls } = setup()
    send({
      event: 'audio.chunk',
      data: { sentenceIndex: 0, seq: 0, mime: 'audio/mpeg', b64: 'QQ==' },
    })
    send({ event: 'done', data: { totalSentences: 1 } })
    expect(calls).not.toContain('speaking:false')
    clips[0]!.onEnd?.()
    expect(calls.filter((call) => call === 'speaking:false')).toHaveLength(1)
  })

  it('stages and reveals cards', () => {
    const { send, calls } = setup()
    send({ event: 'ui.block', data: { id: 'b1', kind: 'text', text: 'Note' } })
    send({ event: 'ui.reveal', data: { id: 'b1' } })
    expect(calls).toEqual(['stage:b1', 'reveal:b1'])
  })

  it('adds the answer after a task to the exchange that asked for it', async () => {
    const memory: ConversationMemory = {
      summary: '',
      recentTurns: [
        { user: 'open the email and read it', bui: 'On it. [Then did: clicked]', page: 'Inbox' },
      ],
    }
    const { send, saved } = setup({
      memory,
      answeringFor: 'open the email and read it',
      memoryStore: {
        load: async () => memory,
        save: async (next) => {
          saved.push(next)
        },
      },
    })
    send({ event: 'reply.sentence', data: { index: 0, text: 'It is a receipt.' } })
    send({ event: 'done', data: { totalSentences: 1 } })
    await vi.waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]!.recentTurns).toEqual([
      {
        user: 'open the email and read it',
        bui: 'On it. [Then did: clicked] It is a receipt.',
        page: 'Inbox',
      },
    ])
  })

  it('remembers the exchange, resolves the job and finishes on done', async () => {
    const { send, saved, calls, stop } = setup()
    send({ event: 'transcript.final', data: { text: 'what is this' } })
    send({ event: 'reply.sentence', data: { index: 0, text: 'A page.' } })
    send({
      event: 'done',
      data: { totalSentences: 1, summary: 'Asked.', pendingJob: { jobId: 4, status: 'succeeded' } },
    })
    await vi.waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]!.summary).toBe('Asked.')
    expect(saved[0]!.recentTurns.at(-1)).toMatchObject({ user: 'what is this', bui: 'A page.' })
    expect(calls).toContain('resolveJob:4')
    expect(calls).toContain('finishVoice:ok')
    expect(calls).toContain('thinking:false')
    expect(stop).toHaveBeenCalled()
  })

  it('shows a voice failure with the text that was not spoken', () => {
    const { send, calls } = setup()
    send({ event: 'reply.sentence', data: { index: 0, text: 'First.' } })
    send({
      event: 'error',
      data: {
        stage: 'tts',
        message: 'voice down',
        reason: 'upstream_unavailable',
        retryable: true,
      },
    })
    send({ event: 'reply.sentence', data: { index: 1, text: 'Second.' } })
    expect(calls).toContain('error:tts:First.')
    expect(calls).toContain('unspoken:First. Second.')
  })

  it('hands actions over with what the turn knows so far', () => {
    const onAction = vi.fn()
    const { send, session } = setup({ onAction })
    session.recordPage('Inbox', ['opened a dialog'])
    send({ event: 'transcript.final', data: { text: 'open it' } })
    send({ event: 'action', data: { type: 'doing', goal: 'open it', text: 'On it.' } })
    const [, context] = onAction.mock.calls[0]!
    expect(context).toMatchObject({
      turnId: 't1',
      transcript: 'open it',
      spokenSoFar: '',
      pageTitle: 'Inbox',
    })
    expect(context.withActivity({ user: 'a', bui: 'b', page: 'c' }).did).toEqual([
      'opened a dialog',
    ])
  })

  it('ignores other turns and stops listening once a newer turn started', () => {
    let active = true
    const { send, calls, stop, session } = setup({ isActive: () => active })
    session.handle({
      type: 'bui/turn-event-message',
      turnId: 'other',
      event: 'turn.cancelled',
      data: null,
    })
    expect(calls).toEqual([])
    active = false
    send({ event: 'reply.sentence', data: { index: 0, text: 'late' } })
    expect(stop).toHaveBeenCalled()
    expect(calls).toEqual([])
  })

  it('reports a sign out instead of failing the turn', () => {
    const { send, calls } = setup()
    send({
      event: 'turn.failed',
      data: { reason: 'unauthorized', message: 'signed out', retryable: false },
    })
    expect(calls).toContain('unauthorized')
    expect(calls.some((call) => call.startsWith('failTurn'))).toBe(false)
  })
})
