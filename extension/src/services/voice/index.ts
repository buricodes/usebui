import { createPushToTalkVoiceService } from './PushToTalkVoiceService'
import type { VoiceService } from './VoiceService'

export type {
  VoiceErrorReason,
  VoiceRecordingEvent,
  VoiceService,
  VoiceState,
} from './VoiceService'

export function createVoiceService(): VoiceService {
  return createPushToTalkVoiceService()
}
