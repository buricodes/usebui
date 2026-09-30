import type { ExecutableAction } from '@/ai/buiAction'
import { describeFieldForValue, toRef } from '@/browser/context/domTree'
import type { BackendResult } from '@/lib/backendError'
import { wordsOf } from '@/lib/text'
import { generateFieldContent } from '@/services/decide'
import type { DecideResult } from '@/services/decide'

const MIN_VALUE_KEY_WORD = 3
const VALUE_KEY_STEM = 5

type ValueSource = {
  userRequest: string
  userWords?: string
  values?: Record<string, string>
}

function valueKeyStems(key: string): string[] {
  return wordsOf(key.replace(/([a-z])([A-Z])/g, '$1 $2'), MIN_VALUE_KEY_WORD).map((word) =>
    word.slice(0, VALUE_KEY_STEM),
  )
}

function matchingValue(values: Record<string, string> | undefined, hints: string[]): string | null {
  if (!values || hints.length === 0) return null
  const words = wordsOf(hints.join(' '))
  const matches = Object.entries(values).filter(([key]) => {
    const stems = valueKeyStems(key)
    return stems.length > 0 && stems.every((stem) => words.some((word) => word.startsWith(stem)))
  })
  return matches.length === 1 ? (matches[0]?.[1] ?? null) : null
}

export async function buildJevAction(
  decision: DecideResult,
  source: ValueSource,
): Promise<BackendResult<ExecutableAction | null>> {
  const built = (action: ExecutableAction | null) => ({ ok: true as const, data: action })
  const { userRequest, userWords, values } = source
  switch (decision.action) {
    case 'point':
    case 'scroll':
    case 'click':
      return built(decision.target ? { type: decision.action, target: decision.target } : null)
    case 'fill': {
      if (!decision.target) return built(null)
      const field = describeFieldForValue(toRef(decision.target))
      const known = matchingValue(values, field.hints)
      if (known) return built({ type: 'fill', target: decision.target, value: known })
      const value = await generateFieldContent({
        goal: userRequest,
        userWords,
        fieldLabel: field.label,
        placeholder: field.placeholder,
        fieldKind: field.kind,
        values,
      })
      if (!value.ok) return value
      return built(value.data ? { type: 'fill', target: decision.target, value: value.data } : null)
    }
    case 'search': {
      const query = await generateFieldContent({
        goal: userRequest,
        userWords,
        fieldLabel: 'search query',
        values,
      })
      if (!query.ok) return query
      return built(query.data ? { type: 'search', query: query.data } : null)
    }
    case 'done':
      return built(null)
  }
}
