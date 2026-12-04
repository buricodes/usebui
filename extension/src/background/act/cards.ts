import {
  CARD_LINGER_MS,
  isFinished,
  visibleCards,
  withImage,
  withTrail,
} from '@/execution/fast/taskCards'
import type { CardImage } from '@/execution/fast/taskCards'
import type { TaskCard } from '@/execution/fast/taskCards'
import { notifyTab } from '@/messaging'
import { BUI_ACT_CARDS_MESSAGE } from '@/services/act/protocol'

import { inlineImage } from './inlineImage'

const cards = new Map<string, TaskCard>()

function prune(now: number) {
  for (const [id, card] of cards) {
    const stale =
      !card.background && isFinished(card) && now - (card.endedAt ?? now) >= CARD_LINGER_MS
    if (stale) cards.delete(id)
  }
}

export function currentCards(): TaskCard[] {
  const now = Date.now()
  prune(now)
  return visibleCards([...cards.values()], now)
}

function publish() {
  const shown = currentCards()
  void chrome.tabs.query({ active: true }).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id !== undefined) notifyTab(tab.id, { type: BUI_ACT_CARDS_MESSAGE, cards: shown })
    }
  })
}

export function setCard(card: TaskCard): void {
  cards.set(card.taskId, card)
  publish()
  if (isFinished(card) && !card.background) setTimeout(publish, CARD_LINGER_MS)
}

export function patchCard(taskId: string, patch: Partial<TaskCard>): void {
  const card = cards.get(taskId)
  if (card) setCard({ ...card, ...patch })
}

export function appendTrail(taskId: string, line: string): void {
  const card = cards.get(taskId)
  if (card) cards.set(taskId, { ...card, trail: withTrail(card.trail, line) })
}

function swapImageSource(taskId: string, from: string, to: string): void {
  const card = cards.get(taskId)
  if (!card?.images) return
  const images = card.images.map((image) => (image.src === from ? { ...image, src: to } : image))
  setCard({ ...card, images })
}

export function appendImage(taskId: string, image: CardImage): void {
  const card = cards.get(taskId)
  if (!card) return
  cards.set(taskId, { ...card, images: withImage(card.images, image) })
  void inlineImage(image.src).then((inlined) => {
    if (inlined) swapImageSource(taskId, image.src, inlined)
  })
}

export function keepImages(taskId: string, keep: (image: CardImage) => boolean): void {
  const card = cards.get(taskId)
  if (card?.images) cards.set(taskId, { ...card, images: card.images.filter(keep) })
}

export function dismissCard(taskId: string): void {
  cards.delete(taskId)
  publish()
}

export function registerCardRefresh(): void {
  chrome.tabs.onActivated.addListener(publish)
}
