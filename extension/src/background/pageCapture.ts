import type { CapturePageRequest, CapturePageResponse } from '@/devtools/captureProtocol'
import { arrayBufferToBase64 } from '@/lib/audioEncoding'
import { describeException } from '@/lib/backendError'

const CORPUS_FOLDER = 'bui-corpus'

function jsonDataUrl(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value, null, 2))
  return `data:application/json;base64,${arrayBufferToBase64(bytes.buffer)}`
}

async function download(url: string, filename: string) {
  await chrome.downloads.download({ url, filename, conflictAction: 'overwrite', saveAs: false })
}

export async function capturePageToCorpus(
  request: CapturePageRequest,
  tab: chrome.tabs.Tab | undefined,
): Promise<CapturePageResponse> {
  if (tab?.id === undefined) return { ok: false, error: 'no tab' }
  try {
    const mhtml = await chrome.pageCapture.saveAsMHTML({ tabId: tab.id })
    if (!mhtml) return { ok: false, error: 'page capture returned nothing' }
    const screenshot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' })
    const folder = `${CORPUS_FOLDER}/${request.meta.name}`
    const page = arrayBufferToBase64(await mhtml.arrayBuffer())
    await download(`data:multipart/related;base64,${page}`, `${folder}/page.mhtml`)
    await download(screenshot, `${folder}/screenshot.png`)
    await download(jsonDataUrl(request.meta), `${folder}/meta.json`)
    await download(jsonDataUrl(request.liveMap), `${folder}/live-map.json`)
    await download(jsonDataUrl(request.liveAudit), `${folder}/live-audit.json`)
    return { ok: true, folder: `~/Downloads/${folder}` }
  } catch (error) {
    return { ok: false, error: describeException(error) }
  }
}
