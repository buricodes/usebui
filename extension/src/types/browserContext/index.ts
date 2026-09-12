export type ContextNode = {
  role: string
  name?: string
  ref?: string
  placeholder?: string
  required?: boolean
  selected?: boolean
  current?: boolean
  expanded?: boolean
  checked?: boolean
  disabled?: boolean
  children?: ContextNode[]
}

export type FocusedElementInfo = {
  type: string
  label?: string
  placeholder?: string
  value?: string
}

export type ContextVerification = {
  urlChanged: boolean
  titleChanged: boolean
  focusedElementChanged: boolean
  dialogsChanged: boolean
  contextChanged: boolean
  fieldValueConfirmed?: boolean
  filledCount?: number
  targetFound?: boolean
}

export type BrowserContext = {
  url: string
  title: string
  viewport: {
    scrollY: number
    width: number
    height: number
  }
  selection?: string
  primaryContent?: string
  focusedElement?: FocusedElementInfo
  tree: ContextNode
  timestamp: number
}
