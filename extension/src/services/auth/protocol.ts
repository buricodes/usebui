export const BUI_HAS_SESSION_MESSAGE = 'bui/has-session'

export type HasSessionRequest = {
  type: typeof BUI_HAS_SESSION_MESSAGE
}

export type HasSessionResponse = {
  hasSession: boolean
}
