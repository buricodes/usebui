export type BuiAction =
  | { type: 'point'; target: string }
  | { type: 'scroll'; target: string }
  | { type: 'click'; target: string }
  | { type: 'fill'; target: string; value: string }
  | { type: 'autofill' }
  | { type: 'search'; query: string }
  | { type: 'reply'; text: string }

export type ResolvedAction = {
  action: BuiAction
  plan?: string[]
}
