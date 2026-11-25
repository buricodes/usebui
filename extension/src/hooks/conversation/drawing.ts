import type { PenTrace } from '@/annotation/renderAnnotations'
import { runAnnotation } from '@/annotation/runAnnotation'
import { MAX_ANNOTATE_MEMORY_CHARS } from '@/const/voice'
import { loadConversationMemory, saveConversationMemory } from '@/services/memory/memoryClient'
import { mergeConversationMemory } from '@/session/conversationMemory'
import type { SpeechItem } from '@/services/speech/speechQueue'

type DrawingDeps = {
  controllerRef: { current: AbortController | null }
  enqueueSpeech: (item: SpeechItem) => void
  onTrace?: PenTrace
}

async function rememberDrawing(request: string, narration: string[]): Promise<void> {
  if (!request || narration.length === 0) return
  const bui = narration.join(' ').slice(0, MAX_ANNOTATE_MEMORY_CHARS)
  const exchange = { user: request, bui, page: document.title }
  await saveConversationMemory(mergeConversationMemory(await loadConversationMemory(), exchange))
}

export function startFastDrawing(request: string, deps: DrawingDeps) {
  deps.controllerRef.current?.abort()
  const controller = new AbortController()
  deps.controllerRef.current = controller
  runAnnotation({
    question: request,
    enqueueSpeech: deps.enqueueSpeech,
    onDone: (narration) => void rememberDrawing(request, narration),
    onTrace: deps.onTrace,
    signal: controller.signal,
  })
}
