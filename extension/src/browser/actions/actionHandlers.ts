import type { ElementClick, FillResult } from '@/browser/actions/useElementActions'

export type ActionHandlers = {
  onPointToElement: (target: string) => Promise<boolean>
  onScrollToElement: (target: string) => Promise<boolean>
  onClickElement: (target: string, click?: ElementClick) => Promise<boolean>
  onFillElement: (target: string, value: string) => Promise<FillResult>
}
