import { lazy, Suspense, useEffect, useState } from 'react'

import { useChatLines } from '@/hooks/conversation/useChatLines'
import { useTaskCards } from '@/hooks/conversation/useTaskCards'
import { VOICE_SHORTCUT_KEYS } from '@/hooks/shortcuts/useVoiceShortcut'
import type { useBuiConversation } from '@/hooks/useBuiConversation'
import type { Point } from '@/lib/geometry'
import { sendCardAction } from '@/services/act/actClient'
import { errandPanel } from '@/workspace/box/errandPanel'

import type { BoxState } from './useBoxState'

const BuiBox = lazy(() =>
  import('@/workspace/box/BuiBox').then((module) => ({ default: module.BuiBox })),
)

type BoxHostProps = {
  conversation: ReturnType<typeof useBuiConversation>
  box: BoxState
  cursor: () => Point
}

function useOpenOnRaise(raised: number, box: BoxState) {
  const [seen, setSeen] = useState(raised)
  if (raised !== seen) {
    setSeen(raised)
    box.show('made')
  }
}

export function BoxHost({ conversation, box, cursor }: BoxHostProps) {
  const { panel, memories } = conversation
  const cards = useTaskCards()
  const chat = useChatLines(box.open)
  const refresh = panel.refresh
  const refreshMemories = memories.refresh
  useOpenOnRaise(panel.raised, box)
  useEffect(() => {
    if (!box.open) return
    refresh()
    refreshMemories()
  }, [box.open, refresh, refreshMemories])
  const made = panel.active && {
    active: panel.active,
    kept: panel.views,
    onPick: panel.show,
    onAsk: conversation.askFromPanel,
    onSpeak: conversation.speakText,
    onRegenerate: panel.regenerate,
  }
  return (
    <Suspense fallback={null}>
      <BuiBox
        open={box.open}
        tab={box.tab}
        onTab={box.setTab}
        onClose={box.close}
        cursor={cursor}
        made={made}
        errands={{
          cards,
          onAction: sendCardAction,
          onSave: (card) => {
            const view = errandPanel(card)
            if (view) panel.keep(view)
          },
        }}
        chat={chat}
        settings={{
          memories: memories.memories,
          problem: memories.problem,
          onForget: memories.forget,
          talkKeys: VOICE_SHORTCUT_KEYS,
        }}
      />
    </Suspense>
  )
}
