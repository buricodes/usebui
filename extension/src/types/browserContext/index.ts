export type LabeledElement = {
  label: string
  selected?: boolean
  current?: boolean
}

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

export type ActiveDialog = {
  label: string
  headings: string[]
  buttons: LabeledElement[]
  links: LabeledElement[]
  inputs: InputInfo[]
}

export type BrowserContext = {
  url: string
  title: string
  page: {
    headings: string[]
    buttons: LabeledElement[]
    links: LabeledElement[]
    inputs: InputInfo[]
    forms: FormInfo[]
  }
  viewport: {
    scrollY: number
    width: number
    height: number
  }
  selection?: string
  primaryContent?: string
  focusedElement?: FocusedElementInfo
  dialogs: string[]
  activeDialog?: ActiveDialog
  timestamp: number
}
