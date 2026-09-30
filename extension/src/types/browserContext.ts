export type ContextNode = {
  role: string
  name?: string
  ref?: string
  placeholder?: string
  value?: string
  required?: boolean
  selected?: boolean
  current?: boolean
  expanded?: boolean
  checked?: boolean
  pressed?: boolean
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
  targetFound?: boolean
}

export type MediaSurface = {
  kind: 'video' | 'canvas' | 'image' | 'embed'
  share: number
  label?: string
  paused?: boolean
  time?: number
  duration?: number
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
  media?: MediaSurface[]
  tree: ContextNode
  timestamp: number
}
