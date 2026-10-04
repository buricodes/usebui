import { VOICE_SHORTCUT_WORDS } from '@/hooks/shortcuts'
import type { VoiceErrorReason } from '@/services/voice'

export function describeVoiceError(reason: VoiceErrorReason): string | null {
  switch (reason) {
    case 'permission-denied':
      return `Mic permission isn't granted on this site, so I can't hear you. If it keeps happening, allow the mic in the address bar and press ${VOICE_SHORTCUT_WORDS} to try again.`
    case 'needs-grant':
      return "I need your okay to use the microphone. I've opened a page for it, allow the mic there and try again."
    case 'mic-blocked':
      return "Your browser is blocking the microphone for me. I've opened a page that shows how to turn it back on."
    case 'no-speech':
      return "I didn't catch that. Try again?"
    case 'unavailable':
      return "I couldn't find a microphone."
    case 'aborted':
      return null
    default:
      return 'Something went wrong trying to listen.'
  }
}

export function isPermissionProblem(reason: VoiceErrorReason): boolean {
  return reason === 'permission-denied' || reason === 'needs-grant' || reason === 'mic-blocked'
}
