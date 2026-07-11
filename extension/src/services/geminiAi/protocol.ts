export const BUI_RESOLVE_MESSAGE = 'bui/resolve-action'

export type ResolveActionRequest = {
  type: typeof BUI_RESOLVE_MESSAGE
  text: string
}
