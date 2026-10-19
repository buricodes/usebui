import type {
  DecideRequest,
  DecideResult,
  FieldValueRequest,
  FillPlanRequest,
  FillPlanResponse,
  RankedChoice,
  TaskStepsRequest,
  TaskStepsResponse,
} from '@/types/api/models.generated'

export const BUI_DECIDE_MESSAGE = 'bui/decide-message'
export const BUI_GENERATE_CONTENT_MESSAGE = 'bui/generate-content-message'
export const BUI_FILL_PLAN_MESSAGE = 'bui/fill-plan-message'
export const BUI_TASK_STEPS_MESSAGE = 'bui/task-steps-message'

export type { DecideResult, FillPlanResponse, RankedChoice, TaskStepsResponse }

export type DecideMessageRequest = DecideRequest & { type: typeof BUI_DECIDE_MESSAGE }

export type GenerateContentMessageRequest = FieldValueRequest & {
  type: typeof BUI_GENERATE_CONTENT_MESSAGE
}

export type FillPlanMessageRequest = FillPlanRequest & { type: typeof BUI_FILL_PLAN_MESSAGE }

export type TaskStepsMessageRequest = TaskStepsRequest & { type: typeof BUI_TASK_STEPS_MESSAGE }
