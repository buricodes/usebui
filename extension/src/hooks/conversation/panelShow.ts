import { wait } from '@/lib/timing'
import { listConversations } from '@/services/conversations/conversationsClient'
import { buildPanelShelf } from '@/workspace/panelShelf'
import type { PanelShelf, PanelTarget } from '@/workspace/panelShelf'
import {
  CONVERSATIONS_SECTION,
  PANELS_SECTION,
  conversationRowTarget,
  flashPanelPart,
  panelPartElement,
  panelRowTarget,
  panelUiElement,
  sectionTarget,
} from '@/workspace/panelPartElement'

const APPEAR_TIMEOUT_MS = 1500
const APPEAR_POLL_MS = 50

export async function loadPanelShelf(): Promise<PanelShelf> {
  const list = await listConversations()
  return buildPanelShelf(list.conversations, Date.now())
}

export type ShowPanelDeps = {
  ensureOpen: () => Promise<void>
  showTarget: (target: PanelTarget) => Promise<boolean>
  clickAt: (target: string) => Promise<boolean>
  pointAt: (target: string) => Promise<boolean>
}

async function appeared(find: () => HTMLElement | null): Promise<HTMLElement | null> {
  for (let waited = 0; waited <= APPEAR_TIMEOUT_MS; waited += APPEAR_POLL_MS) {
    const element = find()
    if (element) return element
    await wait(APPEAR_POLL_MS)
  }
  return null
}

async function unfold(label: string, deps: ShowPanelDeps) {
  const header = sectionTarget(label)
  if (panelUiElement(header)?.getAttribute('aria-expanded') === 'false') await deps.clickAt(header)
}

async function clickThrough(target: PanelTarget, deps: ShowPanelDeps): Promise<boolean> {
  const panelRow = panelRowTarget(target.panelId)
  const conversationRow = conversationRowTarget(target.conversationId)
  await unfold(PANELS_SECTION, deps)
  if (!panelUiElement(panelRow)) {
    await unfold(CONVERSATIONS_SECTION, deps)
    if (!(await appeared(() => panelUiElement(conversationRow)))) return false
    await deps.clickAt(conversationRow)
  }
  if (!(await appeared(() => panelUiElement(panelRow)))) return false
  return deps.clickAt(panelRow)
}

export async function showPanelPart(
  ref: string,
  targets: Record<string, PanelTarget>,
  deps: ShowPanelDeps,
) {
  const target = targets[ref]
  if (!target) return
  await deps.ensureOpen()
  await appeared(() => panelUiElement(sectionTarget(CONVERSATIONS_SECTION)))
  if (!(await clickThrough(target, deps)) && !(await deps.showTarget(target))) return
  if (target.partIndex === undefined) return
  const part = await appeared(() => panelPartElement(target.partIndex ?? 0))
  if (!part) return
  await deps.pointAt(ref)
  flashPanelPart(part)
}
