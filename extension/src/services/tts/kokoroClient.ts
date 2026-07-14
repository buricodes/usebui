import { KOKORO_BASE_URL, KOKORO_VOICE } from '@/lib/env'

const DEFAULT_VOICE = 'af_bella'

export async function synthesizeSpeech(text: string): Promise<ArrayBuffer | null> {
  if (!KOKORO_BASE_URL) return null

  try {
    const response = await fetch(`${KOKORO_BASE_URL}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'kokoro',
        input: text,
        voice: KOKORO_VOICE || DEFAULT_VOICE,
        response_format: 'mp3',
      }),
    })
    if (!response.ok) return null

    return await response.arrayBuffer()
  } catch {
    return null
  }
}
