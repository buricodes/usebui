import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import type { BackendResult } from '@/lib/backendError'
import { openMicrophone, startRecorder, toErrorReason } from '@/services/voice/recorder'
import type { Recorder } from '@/services/voice/recorder'
import { startStreamingTranscriber } from '@/services/voice/streamingTranscriber'
import type { StreamingTranscriber } from '@/services/voice/streamingTranscriber'
import {
  BUI_OFFSCREEN_ACTIVITY_MESSAGE,
  BUI_OFFSCREEN_FINISHED_MESSAGE,
  BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
  BUI_OFFSCREEN_START_MESSAGE,
  BUI_OFFSCREEN_STATUS_MESSAGE,
  BUI_OFFSCREEN_STOP_MESSAGE,
  BUI_STT_TOKEN_MESSAGE,
} from '@/services/voice/protocol'
import type {
  MicStartReply,
  MicStatus,
  OffscreenFinishedMessage,
  OffscreenStartMessage,
} from '@/services/voice/protocol'
import type { VoiceRecordingEvent } from '@/services/voice/VoiceService'

const HEARTBEAT_MS = 20000

let recorder: Recorder | null = null
let transcriber: StreamingTranscriber | null = null
let heartbeat: ReturnType<typeof setInterval> | null = null

async function requestToken(): Promise<string | null> {
  const reply = (await chrome.runtime
    .sendMessage({ type: BUI_STT_TOKEN_MESSAGE })
    .catch(() => undefined)) as BackendResult<{ token?: string }> | undefined
  return reply?.ok ? (reply.data?.token ?? null) : null
}

async function finish(startTabId: number, recording: VoiceRecordingEvent | null) {
  recorder = null
  if (heartbeat) clearInterval(heartbeat)
  heartbeat = null
  const finishing = transcriber
  transcriber = null
  const started = performance.now()
  if (!recording) finishing?.cancel()
  const transcript = recording ? await finishing?.finish() : null
  const message: OffscreenFinishedMessage = {
    type: BUI_OFFSCREEN_FINISHED_MESSAGE,
    startTabId,
    recording: recording && {
      audio: arrayBufferToBase64(await recording.blob.arrayBuffer()),
      contentType: recording.contentType,
      ...(transcript ? { transcript, sttMs: Math.round(performance.now() - started) } : {}),
    },
  }
  chrome.runtime.sendMessage(message).catch(() => undefined)
}

async function start(tabId: number): Promise<MicStartReply> {
  if (recorder) return { ok: true }
  try {
    const stream = await openMicrophone()
    transcriber = startStreamingTranscriber(stream, requestToken())
    recorder = startRecorder(stream, (recording) => void finish(tabId, recording))
  } catch (error) {
    const reason = toErrorReason(error)
    return { ok: false, reason: reason === 'permission-denied' ? 'needs-grant' : reason }
  }
  heartbeat = setInterval(
    () =>
      chrome.runtime.sendMessage({ type: BUI_OFFSCREEN_HEARTBEAT_MESSAGE }).catch(() => undefined),
    HEARTBEAT_MS,
  )
  return { ok: true }
}

function status(): MicStatus {
  return { listening: recorder !== null }
}

chrome.runtime.onMessage.addListener((message: { type?: string }, _sender, sendResponse) => {
  switch (message?.type) {
    case BUI_OFFSCREEN_START_MESSAGE:
      void start((message as OffscreenStartMessage).tabId).then(sendResponse)
      return true
    case BUI_OFFSCREEN_STOP_MESSAGE:
      recorder?.stop()
      sendResponse(status())
      return undefined
    case BUI_OFFSCREEN_ACTIVITY_MESSAGE:
      recorder?.noteActivity()
      sendResponse(status())
      return undefined
    case BUI_OFFSCREEN_STATUS_MESSAGE:
      sendResponse(status())
      return undefined
    default:
      return undefined
  }
})
