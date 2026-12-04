import { VOICE_SHORTCUT_WORDS } from '@/hooks/shortcuts'
import { KEEP_MIC_SETTING } from '@/lib/device'
import type { VoiceErrorReason } from '@/services/voice'

export function describeVoiceError(reason: VoiceErrorReason): string | null {
  switch (reason) {
    case 'permission-denied':
    case 'needs-grant':
      return `Can you allow the microphone for me? Press Allow microphone on the page I just opened. If I keep asking, ${KEEP_MIC_SETTING} when your browser asks.`
    case 'mic-blocked':
      return "Your browser is blocking the microphone for me. I've opened a page that shows how to turn it back on."
    case 'no-speech':
      return "I didn't catch that. Try again?"
    case 'unavailable':
      return "I couldn't find a microphone."
    case 'aborted':
      return null
    default:
      return `Something went wrong trying to listen. Hold ${VOICE_SHORTCUT_WORDS} and try again.`
  }
}

export function isPermissionProblem(reason: VoiceErrorReason): boolean {
  return reason === 'permission-denied' || reason === 'needs-grant' || reason === 'mic-blocked'
}
