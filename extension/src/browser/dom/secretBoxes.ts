import { FILLABLE_SELECTOR, isSecretField } from './fields'
import { childFrameOf, childFrames, frameOffset } from './frames'
import { isVisible } from './visibility'

export type SecretBox = { left: number; top: number; width: number; height: number }

const ASK = 'bui-secret-boxes-ask'
const ANSWER = 'bui-secret-boxes'
const ANSWER_BUDGET_MS = 300

type SecretAnswer = { type: typeof ANSWER; id: string; boxes: SecretBox[] }

function fieldsIn(root: Document | ShadowRoot, found: HTMLElement[]) {
  found.push(...root.querySelectorAll<HTMLElement>(FILLABLE_SELECTOR))
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) fieldsIn(element.shadowRoot, found)
  }
}

function secretBoxesHere(): SecretBox[] {
  const fields: HTMLElement[] = []
  fieldsIn(document, fields)
  return fields
    .filter((field) => isVisible(field) && isSecretField(field))
    .map((field) => {
      const { left, top, width, height } = field.getBoundingClientRect()
      return { left, top, width, height }
    })
}

function isAnswer(data: unknown, id: string): data is SecretAnswer {
  const answer = data as Partial<SecretAnswer> | null
  return answer?.type === ANSWER && answer.id === id && Array.isArray(answer.boxes)
}

function askChildFrames(budgetMs: number): Promise<SecretBox[]> {
  const frames = childFrames().filter((frame) => frame.contentWindow && isVisible(frame))
  if (frames.length === 0) return Promise.resolve([])
  const id = crypto.randomUUID()
  const boxes: SecretBox[] = []
  let answered = 0
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('message', onAnswer)
      resolve(boxes)
    }
    const onAnswer = (event: MessageEvent) => {
      const frame = childFrameOf(event.source)
      if (!frame || !isAnswer(event.data, id)) return
      const offset = frameOffset(frame)
      boxes.push(
        ...event.data.boxes.map((box) => ({
          ...box,
          left: box.left + offset.x,
          top: box.top + offset.y,
        })),
      )
      if (++answered === frames.length) done()
    }
    window.addEventListener('message', onAnswer)
    frames.forEach((frame) =>
      frame.contentWindow!.postMessage({ type: ASK, id, budgetMs: budgetMs / 2 }, '*'),
    )
    setTimeout(done, budgetMs)
  })
}

export async function allSecretBoxes(budgetMs = ANSWER_BUDGET_MS): Promise<SecretBox[]> {
  return [...secretBoxesHere(), ...(await askChildFrames(budgetMs))]
}

export function answerSecretBoxAsks() {
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return
    const ask = event.data as { type?: unknown; id?: unknown; budgetMs?: unknown } | null
    if (ask?.type !== ASK || typeof ask.id !== 'string' || typeof ask.budgetMs !== 'number') return
    const id = ask.id
    void allSecretBoxes(ask.budgetMs / 2).then((boxes) => {
      const answer: SecretAnswer = { type: ANSWER, id, boxes }
      window.parent.postMessage(answer, '*')
    })
  })
}
