import { arrayBufferToBase64 } from '@/lib/audioEncoding'

const MAX_SIDE = 720
const QUALITY = 0.8
const TYPE = 'image/webp'

async function shrink(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  )
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.convertToBlob({ type: TYPE, quality: QUALITY })
}

export async function inlineImage(src: string): Promise<string | undefined> {
  if (src.startsWith('data:')) return undefined
  try {
    const response = await fetch(src, { credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) return undefined
    const small = await shrink(await response.blob())
    return `data:${TYPE};base64,${arrayBufferToBase64(await small.arrayBuffer())}`
  } catch {
    return undefined
  }
}
