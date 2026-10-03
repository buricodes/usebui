import type { DoingTask } from '@/session/doingTask'

export const BUI_OPEN_URL_MESSAGE = 'bui/open-url'

export type OpenUrlRequest = {
  type: typeof BUI_OPEN_URL_MESSAGE
  url: string
  task?: DoingTask
}
