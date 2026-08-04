import { createPushToTalkVoiceService } from './PushToTalkVoiceService'
import type { VoiceService } from './VoiceService'

export type {
  VoiceErrorReason,
  VoiceService,
  VoiceState,
  VoiceTranscriptEvent,
} from './VoiceService'
export { BUI_TRANSCRIBE_MESSAGE } from './protocol'
export type { TranscribeMessageRequest, TranscribeMessageResponse } from './protocol'
export { transcribeAudio } from './transcriptionClient'

export function createVoiceService(): VoiceService {
  return createPushToTalkVoiceService()
}
