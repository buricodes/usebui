import { resolveByRef, toRef } from '@/browser/context/domTree'
import { normalizeUrl } from '@/discovery/urls'
import { readPagesInBackground } from '@/services/research/researchClient'
import type { TaskFollowUp } from '@/types/api/models.generated'

import type { TurnActionContext } from './turnSession'

function linkOf(ref: string): string | null {
  const element = resolveByRef(toRef(ref))
  const anchor = element?.closest('a[href]') ?? element?.querySelector('a[href]')
  return anchor instanceof HTMLAnchorElement ? normalizeUrl(anchor.href) : null
}

export function linksOfRefs(refs: string[]): string[] {
  const links = refs.map(linkOf).filter((link): link is string => link !== null)
  return Array.from(new Set(links))
}

export async function researchFollowUp(goal: string, refs: string[]): Promise<TaskFollowUp> {
  const links = linksOfRefs(refs)
  const pages = links.length > 0 ? await readPagesInBackground(links) : []
  return { question: goal, pages }
}

type ResearchDeps = {
  ask: (followUp: TaskFollowUp, userWords: string) => void
  onBusy: (busy: boolean) => void
}

export function startResearch(
  action: { goal: string; refs: string[] },
  turn: TurnActionContext,
  isFollowUp: boolean,
  deps: ResearchDeps,
): void {
  if (isFollowUp) return
  deps.onBusy(true)
  void researchFollowUp(action.goal || turn.transcript, action.refs).then((followUp) => {
    deps.onBusy(false)
    deps.ask(followUp, turn.transcript)
  })
}
