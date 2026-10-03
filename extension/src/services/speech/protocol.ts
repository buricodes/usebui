export const BUI_SPEAK_MESSAGE = 'bui/speak-message'

export type SpeakMessageRequest = {
  type: typeof BUI_SPEAK_MESSAGE
  text: string
}

export type SpeechPayload = { audio: string; contentType: string }
