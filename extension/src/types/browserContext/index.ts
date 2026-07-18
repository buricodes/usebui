export type InputInfo = {
  type: string
  label: string
  placeholder?: string
  required: boolean
}

export type FormInfo = {
  name?: string
  inputCount: number
}

export type FocusedElementInfo = {
  type: string
  label?: string
  placeholder?: string
}

export type ContextVerification = {
  urlChanged: boolean
  titleChanged: boolean
  focusedElementChanged: boolean
  dialogsChanged: boolean
  contextChanged: boolean
  fieldValueConfirmed?: boolean
  filledCount?: number
}

export type BrowserContext = {
  url: string
  title: string
  page: {
    headings: string[]
    buttons: string[]
    links: string[]
    inputs: InputInfo[]
    forms: FormInfo[]
  }
  viewport: {
    scrollY: number
    width: number
    height: number
  }
  selection?: string
  focusedElement?: FocusedElementInfo
  dialogs: string[]
  timestamp: number
}
