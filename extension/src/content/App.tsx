import { useState } from 'react'

import { useBuiConversation } from '@/hooks/useBuiConversation'
import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useMarqueeSelection } from '@/hooks/useMarqueeSelection'
import { useMousePosition } from '@/hooks/useMousePosition'
import type { VoiceState } from '@/services/voice'
import type { TeachStatus } from '@/hooks/useTeachMode'

import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import type { CursorMode } from './Cursor'
import { Highlight } from './Highlight'
import { MarqueeBox } from './MarqueeBox'

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const [teachStatus, setTeachStatus] = useState<TeachStatus>('done')
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, moveTo } = useCursorTarget(x, y, isThinking)
  const cursorMode: CursorMode =
    voiceState === 'listening' ? 'listening' : isAwaitingSpeech ? 'processing' : 'pointer'
  const cursorColor = teachStatus === 'presenting' ? 'var(--bui-teach)' : 'var(--bui-primary)'
  const {
    ripple,
    cursorPressed,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    autofillFields,
    readRelatedStatus,
  } = useElementActions(moveTo)
  const { marqueeRect, selectionRect } = useMarqueeSelection()

  useBuiConversation({
    onPointToElement: pointToElement,
    onScrollToElement: scrollToElement,
    onClickElement: clickElement,
    onFillElement: fillElement,
    onAutofillFields: autofillFields,
    onReadRelatedStatus: readRelatedStatus,
    onThinkingChange: setIsThinking,
    onVoiceStateChange: setVoiceState,
    onAwaitingSpeechChange: setIsAwaitingSpeech,
    onAudioErrorChange: setHasAudioError,
    onTeachStatusChange: setTeachStatus,
  })

  return (
    <>
      <Cursor
        color={cursorColor}
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding || cursorMode !== 'pointer'}
        pressed={cursorPressed}
        mode={cursorMode}
        hasAudioError={hasAudioError}
      />
      {selectionRect && <Highlight rect={selectionRect} />}
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} />}
      {marqueeRect && <MarqueeBox {...marqueeRect} />}
    </>
  )
}
