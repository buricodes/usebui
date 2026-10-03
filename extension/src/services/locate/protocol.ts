import type { LocateRequest, LocateResult as WireLocateResult } from '@/types/api/models.generated'

export const BUI_LOCATE_MESSAGE = 'bui/locate-message'

export type LocateMessageRequest = Omit<LocateRequest, 'image' | 'width' | 'height'> & {
  type: typeof BUI_LOCATE_MESSAGE
}

export type LocateResult = WireLocateResult & { width: number; height: number }
