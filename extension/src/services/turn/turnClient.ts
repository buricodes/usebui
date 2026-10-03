import { notify } from '@/messaging'

import { BUI_TURN_ABORT_MESSAGE } from './protocol'

export function abortActiveTurn(): void {
  notify({ type: BUI_TURN_ABORT_MESSAGE })
}
