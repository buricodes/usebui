import { createOffscreenVoiceService } from './OffscreenVoiceService'
import type { VoiceService } from './VoiceService'

export type {
  VoiceErrorReason,
  VoiceRecordingEvent,
  VoiceService,
  VoiceState,
} from './VoiceService'

export function createVoiceService(): VoiceService {
  return createOffscreenVoiceService()
}
