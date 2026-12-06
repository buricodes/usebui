import { answerSecretBoxAsks } from '@/browser/dom/secretBoxes'
import { pointerFromChildFrame, sendToParentFrame } from '@/cursor/framePointer'

function relayPointer() {
  const moved = (event: MouseEvent) =>
    sendToParentFrame({ kind: 'move', x: event.clientX, y: event.clientY })

  window.addEventListener('mousemove', moved, { capture: true, passive: true })
  window.addEventListener('mousedown', moved, { capture: true, passive: true })
  document.addEventListener('mouseleave', () => sendToParentFrame({ kind: 'leave' }))
  window.addEventListener('message', (event) => {
    const pointer = pointerFromChildFrame(event)
    if (pointer) sendToParentFrame(pointer)
  })
}

if (window !== window.top) {
  relayPointer()
  answerSecretBoxAsks()
}
