import { useState } from 'react'

import { useAutocorrect } from '@/hooks/useAutocorrect'
import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useMarqueeSelection } from '@/hooks/useMarqueeSelection'
import { useMousePosition } from '@/hooks/useMousePosition'
import type { VoiceState } from '@/services/voice'

import { AutocorrectSuggestion } from './AutocorrectSuggestion'
import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import type { CursorMode } from './Cursor'
import { FloatingDock } from './FloatingDock'
import { Highlight } from './Highlight'
import { MarqueeBox } from './MarqueeBox'

export function App() {
  const [isThinking, setIsThinking] = useState(true)
  const [voiceState, setVoiceState] = useState<VoiceState>('idle')
  const [isAwaitingSpeech, setIsAwaitingSpeech] = useState(false)
  const [hasAudioError, setHasAudioError] = useState(false)
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, moveTo } = useCursorTarget(x, y, isThinking)
  const cursorMode: CursorMode =
    voiceState === 'listening' ? 'listening' : isAwaitingSpeech ? 'processing' : 'pointer'
  const {
    ripple,
    cursorPressed,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    autofillFields,
  } = useElementActions(moveTo)
  const { marqueeRect, selectionRect } = useMarqueeSelection()
  const { suggestion, acceptSuggestion, dismissSuggestion } = useAutocorrect()

  return (
    <>
      <Cursor
        color="var(--bui-primary)"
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
      {suggestion && (
        <AutocorrectSuggestion
          correctedText={suggestion.correctedText}
          rect={suggestion.rect}
          onAccept={acceptSuggestion}
          onDismiss={dismissSuggestion}
        />
      )}
      <FloatingDock
        onPointToElement={pointToElement}
        onScrollToElement={scrollToElement}
        onClickElement={clickElement}
        onFillElement={fillElement}
        onAutofillFields={autofillFields}
        onThinkingChange={setIsThinking}
        onVoiceStateChange={setVoiceState}
        onAwaitingSpeechChange={setIsAwaitingSpeech}
        onAudioErrorChange={setHasAudioError}
      />
    </>
  )
}
