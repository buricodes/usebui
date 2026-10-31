import { describe, expect, it } from 'vitest'

import { deviceOf } from '@/lib/device'
import type { ConversationMemory } from '@/session/conversationMemory'

import { buildTurnRequest } from './turnRequest'

const context = {
  url: 'https://example.com',
  title: 'Example',
  viewport: { scrollY: 0, width: 800, height: 600 },
  tree: { role: 'main' },
  timestamp: 1,
}

const empty = { pageChanges: [], journey: [] }
const device = deviceOf(navigator.userAgent)

describe('buildTurnRequest', () => {
  it('leaves out every empty optional part', () => {
    const request = buildTurnRequest({
      turnId: 't1',
      source: { kind: 'transcript', transcript: 'hello', sttMs: 300 },
      context,
      memory: null,
      gestures: [],
      pendingReply: null,
      recorded: empty,
    })
    expect(request).toEqual({
      type: 'bui/turn-message',
      turnId: 't1',
      payload: { context, transcript: 'hello', clientSttMs: 300, device },
    })
    expect(JSON.parse(JSON.stringify(request.payload))).toEqual({
      context,
      transcript: 'hello',
      clientSttMs: 300,
      ...(device && { device }),
    })
  })

  it('carries memory, gestures, the pending reply and the recorded activity', () => {
    const memory: ConversationMemory = {
      summary: 'Talked about email.',
      recentTurns: [{ user: 'hi', bui: 'hey', page: 'Inbox' }],
      lastTask: { userRequest: 'open inbox', steps: ['clicked Inbox'], outcome: 'done' },
    }
    const request = buildTurnRequest({
      turnId: 't2',
      source: { kind: 'proactive' },
      context,
      memory,
      gestures: [
        {
          kind: 'region',
          surface: 'dom',
          candidates: [
            {
              score: 0.9,
              tag: 'A',
              rect: { left: 0, top: 0, width: 1, height: 1 },
              style: { color: '', backgroundColor: '', fontSize: '', display: '', visibility: '' },
            },
          ],
        },
      ],
      pendingReply: { unspokenText: 'and then', pageTitle: 'Inbox' },
      recorded: { pageChanges: [{ atMs: 1, line: 'opened' }], journey: [] },
      pendingJobId: 7,
    })
    expect(request.payload).toMatchObject({
      proactive: true,
      historySummary: 'Talked about email.',
      recentTurns: memory.recentTurns,
      lastInteraction: memory.lastTask,
      pendingReply: { unspokenText: 'and then', pageTitle: 'Inbox' },
      pageChanges: [{ atMs: 1, line: 'opened' }],
      pendingJobId: 7,
    })
    expect(request.payload.journey).toBeUndefined()
    expect(request.payload.gestures).toHaveLength(1)
  })

  it('carries what to answer after a finished task', () => {
    const request = buildTurnRequest({
      turnId: 't4',
      source: { kind: 'proactive' },
      context,
      memory: null,
      gestures: [],
      pendingReply: null,
      recorded: empty,
      followUp: { question: 'read the email out loud' },
    })
    expect(request.payload).toEqual({
      context,
      proactive: true,
      followUp: { question: 'read the email out loud' },
      device,
    })
  })

  it('sends recorded audio outside the payload', () => {
    const request = buildTurnRequest({
      turnId: 't3',
      source: { kind: 'audio', audio: 'QUJD', contentType: 'audio/webm' },
      context,
      memory: null,
      gestures: [],
      pendingReply: null,
      recorded: empty,
    })
    expect(request.audio).toBe('QUJD')
    expect(request.contentType).toBe('audio/webm')
    expect(request.payload.transcript).toBeUndefined()
  })
})
