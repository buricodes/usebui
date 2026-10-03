import { listen, notify, trySend } from '@/messaging'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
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
import type { MicStartReply, MicStatus, OffscreenFinishedMessage } from '@/services/voice/protocol'
import type { VoiceRecordingEvent } from '@/services/voice/VoiceService'

const HEARTBEAT_MS = 20000

let recorder: Recorder | null = null
let transcriber: StreamingTranscriber | null = null
let heartbeat: ReturnType<typeof setInterval> | null = null

async function requestToken(): Promise<string | null> {
  const reply = await trySend({ type: BUI_STT_TOKEN_MESSAGE })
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
  notify(message)
}

async function start(tabId: number): Promise<MicStartReply> {
  if (recorder) return { ok: true }
  let stream: MediaStream | null = null
  try {
    stream = await openMicrophone()
    transcriber = startStreamingTranscriber(stream, requestToken())
    recorder = startRecorder(stream, (recording) => void finish(tabId, recording))
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop())
    transcriber?.cancel()
    transcriber = null
    recorder = null
    const reason = toErrorReason(error)
    return { ok: false, reason: reason === 'permission-denied' ? 'needs-grant' : reason }
  }
  heartbeat = setInterval(() => notify({ type: BUI_OFFSCREEN_HEARTBEAT_MESSAGE }), HEARTBEAT_MS)
  return { ok: true }
}

function status(): MicStatus {
  return { listening: recorder !== null }
}

listen(BUI_OFFSCREEN_START_MESSAGE, (message) => start(message.tabId))
listen(BUI_OFFSCREEN_STOP_MESSAGE, () => {
  recorder?.stop()
  return status()
})
listen(BUI_OFFSCREEN_ACTIVITY_MESSAGE, () => {
  recorder?.noteActivity()
  return status()
})
listen(BUI_OFFSCREEN_STATUS_MESSAGE, () => status())
