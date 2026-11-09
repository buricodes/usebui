import type { DiscoveryStart } from '@/hooks/useDiscovery'
import { readPagesInBackground } from '@/services/research/researchClient'
import type { TaskFollowUp } from '@/types/api/models.generated'
import type { DiscoveryUpdate } from '@/types/discovery'

import { rememberDiscovery } from './turnMemory'
import type { TurnActionContext } from './turnSession'

type LookupPlan = { urls: string[]; notOnSite: boolean }

export function lookupPlan(update: DiscoveryUpdate): LookupPlan {
  const [closest] = update.alternatives
  if (update.status === 'found' && update.result)
    return { urls: [update.result.url], notOnSite: false }
  if (update.status === 'ambiguous' && update.result) {
    return { urls: [update.result.url, ...(closest ? [closest.url] : [])], notOnSite: false }
  }
  return { urls: closest ? [closest.url] : [], notOnSite: true }
}

export async function lookupFollowUp(
  question: string,
  update: DiscoveryUpdate,
  searchWeb = true,
): Promise<TaskFollowUp> {
  const plan = lookupPlan(update)
  const pages = plan.urls.length > 0 ? await readPagesInBackground(plan.urls) : []
  if (!searchWeb) return { question, pages }
  const notOnSite = plan.notOnSite || pages.length === 0
  return { question, kind: 'lookup', pages, ...(notOnSite ? { notOnSite } : {}) }
}

type LookupDeps = {
  ask: (followUp: TaskFollowUp, userWords: string) => void
  onBusy: (busy: boolean) => void
  startDiscovery: (goal: string, synonyms: string[], start?: DiscoveryStart) => void
  isCurrent: () => boolean
}

type DiscoverAction = { goal: string; synonyms: string[]; answerAfter?: string }

function answerFromLookup(
  question: string,
  update: DiscoveryUpdate,
  turn: TurnActionContext,
  deps: LookupDeps,
) {
  if (!deps.isCurrent()) return
  deps.onBusy(true)
  void lookupFollowUp(question, update).then((followUp) => {
    deps.onBusy(false)
    if (deps.isCurrent()) deps.ask(followUp, turn.transcript)
  })
}

export function startWebLookup(
  question: string,
  turn: TurnActionContext,
  isFollowUp: boolean,
  deps: Pick<LookupDeps, 'ask' | 'isCurrent'>,
): void {
  if (isFollowUp || !deps.isCurrent()) return
  deps.ask({ question, kind: 'lookup', pages: [], notOnSite: true }, turn.transcript)
}

export function startDiscoverAction(
  action: DiscoverAction,
  turn: TurnActionContext,
  isFollowUp: boolean,
  deps: LookupDeps,
): void {
  const { goal, synonyms, answerAfter } = action
  if (!answerAfter || isFollowUp) {
    deps.startDiscovery(goal, synonyms, {
      answerIfMissing: !isFollowUp,
      onSettled: (update) => {
        void rememberDiscovery(turn, update)
        if (isFollowUp || update.status !== 'not-found') return
        answerFromLookup(turn.transcript || goal, update, turn, deps)
      },
    })
    return
  }
  deps.startDiscovery(goal, synonyms, {
    quiet: true,
    onSettled: (update) => {
      void rememberDiscovery(turn, update)
      answerFromLookup(answerAfter, update, turn, deps)
    },
  })
}
