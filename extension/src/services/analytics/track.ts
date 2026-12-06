import { trySend } from '@/messaging'

import { BUI_TRACK_MESSAGE } from './protocol'
import type { AnalyticsEvent, AnalyticsProps } from './protocol'

export function track(event: AnalyticsEvent, props?: AnalyticsProps): void {
  void trySend({ type: BUI_TRACK_MESSAGE, event, props })
}
