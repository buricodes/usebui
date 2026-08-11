export type TeachStepType = 'move' | 'click' | 'highlight' | 'message'
export type TeachStep = { type: TeachStepType; target?: string; explanation: string }

export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'autofill' }
  | { type: 'search'; query: string }
  | { type: 'reply'; text: string }
  | { type: 'teach'; steps: TeachStep[]; closing?: string }

export type ResolvedAction = {
  action: BuiAction
  plan?: string[]
}
