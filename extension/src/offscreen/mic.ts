import { listen, notify, trySend } from '@/messaging'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { micPermission } from '@/services/voice/micPermission'
import { openMicrophone, startRecorder, toErrorReason } from '@/services/voice/recorder'
import type { Recorder } from '@/services/voice/recorder'
import { startStreamingTranscriber } from '@/offscreen/streamingTranscriber'
import type { StreamingTranscriber } from '@/offscreen/streamingTranscriber'
import type { ListenGrant } from '@/offscreen/listenDialects'
import { BUI_STT_TOKEN_MESSAGE } from '@/services/voice/protocol'
import {
  BUI_OFFSCREEN_FINISHED_MESSAGE,
  BUI_OFFSCREEN_HEARTBEAT_MESSAGE,
  BUI_OFFSCREEN_START_MESSAGE,
  BUI_OFFSCREEN_STATUS_MESSAGE,
  BUI_OFFSCREEN_STOP_MESSAGE,
} from '@/offscreen/protocol'
import type { MicStartReply, MicStatus } from '@/services/voice/protocol'
import type { OffscreenFinishedMessage } from '@/offscreen/protocol'
import type { VoiceRecordingEvent } from '@/services/voice/VoiceService'

const HEARTBEAT_MS = 20000

let recorder: Recorder | null = null
let transcriber: StreamingTranscriber | null = null
let heartbeat: ReturnType<typeof setInterval> | null = null

async function requestGrant(): Promise<ListenGrant | null> {
  const reply = await trySend({ type: BUI_STT_TOKEN_MESSAGE })
  const { token, provider } = (reply?.ok && reply.data) || {}
  return token && provider ? { token, provider } : null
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

async function refusal(error: unknown): Promise<MicStartReply> {
  const reason = toErrorReason(error)
  if (reason !== 'permission-denied') return { ok: false, reason }
  return { ok: false, reason: (await micPermission()) === 'denied' ? 'mic-blocked' : 'needs-grant' }
}

// A press, release and press again can all arrive while the microphone is still opening, so
// one start is shared and a stop that lands mid start ends the recording once it exists.
let starting: Promise<MicStartReply> | null = null
let stopWhenStarted = false

function start(tabId: number, keyterms: string[]): Promise<MicStartReply> {
  if (starting) {
    stopWhenStarted = false
    return starting
  }
  starting = open(tabId, keyterms).finally(() => {
    starting = null
    if (stopWhenStarted) recorder?.stop()
    stopWhenStarted = false
  })
  return starting
}

function stop(): MicStatus {
  if (starting) stopWhenStarted = true
  recorder?.stop()
  return status()
}

async function open(tabId: number, keyterms: string[]): Promise<MicStartReply> {
  if (recorder) return { ok: true }
  if ((await micPermission()) === 'denied') return { ok: false, reason: 'mic-blocked' }
  let stream: MediaStream | null = null
  try {
    stream = await openMicrophone()
    transcriber = startStreamingTranscriber(stream, requestGrant(), keyterms)
    recorder = startRecorder(stream, (recording) => void finish(tabId, recording))
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop())
    transcriber?.cancel()
    transcriber = null
    recorder = null
    return refusal(error)
  }
  heartbeat = setInterval(() => notify({ type: BUI_OFFSCREEN_HEARTBEAT_MESSAGE }), HEARTBEAT_MS)
  return { ok: true }
}

function status(): MicStatus {
  return { listening: recorder !== null }
}

listen(BUI_OFFSCREEN_START_MESSAGE, (message) => start(message.tabId, message.keyterms))
listen(BUI_OFFSCREEN_STOP_MESSAGE, () => stop())
listen(BUI_OFFSCREEN_STATUS_MESSAGE, () => status())
