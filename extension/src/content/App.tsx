import { useState } from 'react'

import { useAutocorrect } from '@/hooks/useAutocorrect'
import { useClipboardNotice } from '@/hooks/useClipboardNotice'
import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useElementActions } from '@/browser/actions/useElementActions'
import { useMarqueeSelection } from '@/hooks/useMarqueeSelection'
import { useMousePosition } from '@/hooks/useMousePosition'

import { AIOutput } from './AIOutput'
import { AutocorrectSuggestion } from './AutocorrectSuggestion'
import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import { FloatingDock } from './FloatingDock'
import { Highlight } from './Highlight'
import { MarqueeBox } from './MarqueeBox'
import { SelectionDialog } from './SelectionDialog'

export function App() {
  const [isThinking, setIsThinking] = useState(false)
  const { x, y, isVisible: isMouseVisible } = useMousePosition()
  const { targetX, targetY, isGliding, moveTo } = useCursorTarget(x, y, isThinking)
  const {
    highlightRect,
    ripple,
    cursorPressed,
    pointToElement,
    scrollToElement,
    clickElement,
    fillElement,
    autofillFields,
  } = useElementActions(moveTo)
  const { marqueeRect, selectionRect, selectionText, selectionHtml, clearSelection } =
    useMarqueeSelection()
  const { suggestion, acceptSuggestion, dismissSuggestion } = useAutocorrect()
  const { notice, copyToClipboard } = useClipboardNotice()

  function handleCopyContent() {
    clearSelection()
    copyToClipboard(selectionText, "Couldn't find anything to copy.", 'Copied — ready to paste.')
  }

  function handleFindElement() {
    clearSelection()
    copyToClipboard(selectionHtml, "Couldn't find that element.", 'Found it — ready to paste.')
  }

  return (
    <>
      <Cursor
        color="var(--bui-primary)"
        x={targetX}
        y={targetY}
        visible={isMouseVisible || isGliding}
        pressed={cursorPressed}
      />
      {highlightRect && <Highlight rect={highlightRect} />}
      {selectionRect && <Highlight rect={selectionRect} />}
      {ripple && <ClickRipple x={ripple.x} y={ripple.y} />}
      {marqueeRect && <MarqueeBox {...marqueeRect} />}
      {selectionRect && (
        <SelectionDialog
          snippet={selectionText}
          onSearch={clearSelection}
          onCopyContent={handleCopyContent}
          onFindElement={handleFindElement}
          onInstruction={clearSelection}
          onCancel={clearSelection}
        />
      )}
      {notice && (
        <div className="bui-selection-toast">
          <AIOutput text={notice} />
        </div>
      )}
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
      />
    </>
  )
}
