import { pushDebugLogs } from '@/lib/debugLog'

export function playAudioBuffer(buffer: ArrayBuffer): void {
  const url = URL.createObjectURL(new Blob([buffer], { type: 'audio/mpeg' }))
  const audio = new Audio(url)

  audio.addEventListener('ended', () => URL.revokeObjectURL(url))
  audio.play().catch((error) => {
    pushDebugLogs([
      `[kokoro] playback failed: ${error instanceof Error ? error.message : String(error)}`,
    ])
    URL.revokeObjectURL(url)
  })
}
