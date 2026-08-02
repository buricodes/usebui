import { BUI_BACKEND_URL } from '@/lib/env'

export type SynthesizedSpeech = { buffer: ArrayBuffer; contentType: string }

export async function synthesizeSpeech(text: string): Promise<SynthesizedSpeech | null> {
  if (!BUI_BACKEND_URL) return null

  try {
    const response = await fetch(`${BUI_BACKEND_URL}/api/v1/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    if (!response.ok) return null

    const buffer = await response.arrayBuffer()
    const contentType = response.headers.get('content-type') ?? 'audio/mpeg'
    return { buffer, contentType }
  } catch {
    return null
  }
}
