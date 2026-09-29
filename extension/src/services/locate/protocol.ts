export const BUI_LOCATE_MESSAGE = 'bui/locate-message'

export type LocateMessageRequest = {
  type: typeof BUI_LOCATE_MESSAGE
  goal: string
  userWords?: string
  steps: string[]
}

export type LocateResult = {
  found: boolean
  x: number
  y: number
  action?: 'click' | 'type'
  label?: string
  width: number
  height: number
}
