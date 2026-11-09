import { DOING_MODES, FINAL_VERBS } from '@/ai/turnAction'
import type { TurnAction } from '@/ai/turnAction'
import { normalizeUrl } from '@/discovery/urls'
import { AGENT_NAMES } from '@/session/agentJob'

type RawAction = Record<string, unknown>
type ActionReader = (raw: RawAction) => TurnAction | null

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

function textOf(raw: RawAction): string {
  return typeof raw.text === 'string' ? raw.text : ''
}

function filledText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined
}

function parseValues(values: unknown): Record<string, string> {
  if (typeof values !== 'object' || values === null) return {}
  const entries = Object.entries(values).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim() !== '',
  )
  return Object.fromEntries(entries)
}

function stringsOf(list: unknown): string[] {
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : []
}

const ACTION_READERS: Record<string, ActionReader> = {
  reply: (raw) => (typeof raw.text === 'string' ? { type: 'reply', text: raw.text } : null),
  background_task: ({ agentName, jobId, taskType }) =>
    isOneOf(AGENT_NAMES, agentName) && typeof jobId === 'number' && typeof taskType === 'string'
      ? { type: 'background_task', agentName, jobId, taskType }
      : null,
  doing: (raw) =>
    typeof raw.goal === 'string'
      ? {
          type: 'doing',
          text: textOf(raw),
          goal: raw.goal,
          values: parseValues(raw.values),
          finalAction: isOneOf(FINAL_VERBS, raw.finalAction) ? raw.finalAction : undefined,
          mode: isOneOf(DOING_MODES, raw.mode) ? raw.mode : undefined,
          answerAfter: filledText(raw.answerAfter),
        }
      : null,
  annotate: (raw) =>
    typeof raw.goal === 'string' ? { type: 'annotate', text: textOf(raw), goal: raw.goal } : null,
  panel: (raw) => {
    const [ref] = stringsOf(raw.refs)
    const goal = filledText(raw.goal)
    return goal ? { type: 'panel', text: textOf(raw), goal, ...(ref ? { ref } : {}) } : null
  },
  show_panel: (raw) => {
    const [ref] = stringsOf(raw.refs)
    return ref ? { type: 'show_panel', text: textOf(raw), ref } : null
  },
  remember: (raw) => ({ type: 'remember', text: textOf(raw) }),
  forget: (raw) => ({ type: 'forget', text: textOf(raw) }),
  discover: (raw) =>
    typeof raw.goal === 'string'
      ? {
          type: 'discover',
          text: textOf(raw),
          goal: raw.goal,
          synonyms: stringsOf(raw.synonyms),
          answerAfter: filledText(raw.answerAfter),
        }
      : null,
  research: (raw) => {
    const refs = stringsOf(raw.refs)
    const goal = typeof raw.goal === 'string' ? raw.goal : ''
    return refs.length > 0 ? { type: 'research', text: textOf(raw), goal, refs } : null
  },
  web: (raw) => {
    const goal = filledText(raw.goal)
    return goal ? { type: 'web', text: textOf(raw), goal } : null
  },
  open: (raw) => {
    const url = typeof raw.url === 'string' ? normalizeUrl(raw.url) : null
    return url ? { type: 'open', text: textOf(raw), url } : null
  },
}

export function parseTurnAction(parsed: unknown): TurnAction | null {
  if (typeof parsed !== 'object' || parsed === null) return null
  const raw = parsed as RawAction
  const read = typeof raw.type === 'string' ? ACTION_READERS[raw.type] : undefined
  return read ? read(raw) : null
}
