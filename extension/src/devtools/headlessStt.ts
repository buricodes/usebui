import { startStreamingTranscriber } from '@/offscreen/streamingTranscriber'
import type { ListenGrant } from '@/offscreen/listenDialects'

declare global {
  interface Window {
    __buiStt?: (
      grant: ListenGrant,
      wavBase64: string,
    ) => Promise<{ text: string | null; ms: number }>
  }
}

window.__buiStt = async (grant, wavBase64) => {
  const context = new AudioContext()
  const bytes = Uint8Array.from(atob(wavBase64), (char) => char.charCodeAt(0))
  const speech = await context.decodeAudioData(bytes.buffer)
  const destination = context.createMediaStreamDestination()
  const player = context.createBufferSource()
  player.buffer = speech
  player.connect(destination)
  const transcriber = startStreamingTranscriber(destination.stream, Promise.resolve(grant))
  player.start()
  await new Promise((resolve) => setTimeout(resolve, speech.duration * 1000 + 800))
  const started = performance.now()
  const text = await transcriber.finish()
  void context.close()
  return { text, ms: Math.round(performance.now() - started) }
}
