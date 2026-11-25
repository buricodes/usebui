import { listen } from '@/messaging'
import { BUI_CHAT_REQUEST_MESSAGE } from '@/services/chat/protocol'

import { chatLines } from '../chat/chatLog'

export function registerChatHandlers() {
  listen(BUI_CHAT_REQUEST_MESSAGE, () => chatLines())
}
