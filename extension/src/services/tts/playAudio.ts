import { pushDebugLogs } from '@/lib/debugLog'

let audioContext: AudioContext | null = null

function getAudioContext(): AudioContext {
  audioContext ??= new AudioContext()
  return audioContext
}

export async function playAudioBuffer(buffer: ArrayBuffer): Promise<void> {
  try {
    const context = getAudioContext()
    if (context.state === 'suspended') await context.resume()

    const decoded = await context.decodeAudioData(buffer)
    const source = context.createBufferSource()
    source.buffer = decoded
    source.connect(context.destination)
    source.start()
  } catch (error) {
    pushDebugLogs([
      `[speech] playback failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
  }
}
