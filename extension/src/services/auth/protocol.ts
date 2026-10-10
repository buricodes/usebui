export const BUI_HAS_SESSION_MESSAGE = 'bui/has-session'

export type HasSessionRequest = {
  type: typeof BUI_HAS_SESSION_MESSAGE
}

export type HasSessionResponse = {
  hasSession: boolean
}

export const BUI_PROFILE_MESSAGE = 'bui/profile'

export type ProfileRequest = {
  type: typeof BUI_PROFILE_MESSAGE
}

export type SignedInProfile = {
  name: string
  email?: string
  imageUrl?: string
}
