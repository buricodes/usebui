export const BUI_SPEAK_MESSAGE = 'bui/speak-message'

export type SpeakMessageRequest = {
  type: typeof BUI_SPEAK_MESSAGE
  text: string
}

export type SpeechPayload = { audio: string; contentType: string }

export const BUI_SIGNED_OUT_NOTICE_MESSAGE = 'bui/signed-out-notice'

export type SignedOutNoticeRequest = { type: typeof BUI_SIGNED_OUT_NOTICE_MESSAGE }
