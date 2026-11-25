import { useEffect, useState } from 'react'

import { listen } from '@/messaging'
import { requestChat } from '@/services/chat/chatClient'
import { BUI_CHAT_MESSAGE } from '@/services/chat/protocol'
import type { ChatLine } from '@/session/chatLines'

export function useChatLines(active: boolean): ChatLine[] {
  const [lines, setLines] = useState<ChatLine[]>([])
  useEffect(() => {
    if (!active) return
    void requestChat().then(setLines)
    return listen(BUI_CHAT_MESSAGE, (message) => {
      setLines(message.lines)
      return undefined
    })
  }, [active])
  return lines
}
