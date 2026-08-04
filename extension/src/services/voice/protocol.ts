export const BUI_TRANSCRIBE_MESSAGE = 'bui/transcribe-message'

export type TranscribeMessageRequest = {
  type: typeof BUI_TRANSCRIBE_MESSAGE
  audio: string
  contentType: string
  provider: string
}

export type TranscribeMessageResponse = { text: string; languageCode: string } | null
