import type { Info } from './apperr.generated'

export interface Body {
  code: number
  message: string
  data?: unknown
  error?: Info
}
