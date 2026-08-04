import { base64ToArrayBuffer } from '@/utils/audioEncoding'
import { BUI_BACKEND_URL } from '@/lib/env'

export type TranscriptionResult = { text: string; languageCode: string }

function extensionFor(contentType: string): string {
  switch (contentType) {
    case 'audio/webm':
      return '.webm'
    case 'audio/wav':
    case 'audio/x-wav':
      return '.wav'
    case 'audio/mp4':
      return '.mp4'
    case 'audio/ogg':
      return '.ogg'
    default:
      return '.webm'
  }
}

export async function transcribeAudio(
  audioBase64: string,
  contentType: string,
  provider: string,
): Promise<TranscriptionResult | null> {
  if (!BUI_BACKEND_URL) return null

  try {
    const audioBlob = new Blob([base64ToArrayBuffer(audioBase64)], { type: contentType })

    const formData = new FormData()
    formData.append('audio', audioBlob, `recording${extensionFor(contentType)}`)
    formData.append('provider', provider)

    const response = await fetch(`${BUI_BACKEND_URL}/api/v1/transcribe`, {
      method: 'POST',
      body: formData,
    })
    if (!response.ok) return null

    const envelope = await response.json()
    const text = envelope?.data?.text
    if (typeof text !== 'string') return null

    return { text, languageCode: envelope?.data?.languageCode ?? '' }
  } catch {
    return null
  }
}
