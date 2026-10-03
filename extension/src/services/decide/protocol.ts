import type {
  DecideRequest,
  DecideResult,
  FieldValueRequest,
  RankedChoice,
} from '@/types/api/models.generated'

export const BUI_DECIDE_MESSAGE = 'bui/decide-message'
export const BUI_GENERATE_CONTENT_MESSAGE = 'bui/generate-content-message'

export type { DecideResult, RankedChoice }

export type DecideMessageRequest = DecideRequest & { type: typeof BUI_DECIDE_MESSAGE }

export type GenerateContentMessageRequest = FieldValueRequest & {
  type: typeof BUI_GENERATE_CONTENT_MESSAGE
}
