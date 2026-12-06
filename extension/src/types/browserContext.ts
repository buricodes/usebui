import type { TrustedInputResult } from '@/services/trustedInput/protocol'

export type {
  BrowserContext,
  ContextNode,
  FocusedElementInfo,
  MediaSurface,
} from './api/models.generated'

export type ContextVerification = {
  urlChanged: boolean
  titleChanged: boolean
  focusedElementChanged: boolean
  dialogsChanged: boolean
  contextChanged: boolean
  fieldValueConfirmed?: boolean
  targetFound?: boolean
  trustedInput?: TrustedInputResult
}
