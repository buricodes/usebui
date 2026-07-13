import { useEffect, useState } from 'react'

import { useCursorTarget } from '@/hooks/useCursorTarget'
import { useElementActions } from '@/hooks/useElementActions'
import { useMarqueeSelection } from '@/hooks/useMarqueeSelection'
import { useMousePosition } from '@/hooks/useMousePosition'

import { AIOutput } from './AIOutput'
import { ClickRipple } from './ClickRipple'
import { Cursor } from './Cursor'
import { FloatingDock } from './FloatingDock'
import { Highlight } from './Highlight'
import { MarqueeBox } from './MarqueeBox'
import { SelectionDialog } from './SelectionDialog'

const NOTICE_DURATION_MS = 2200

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
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), NOTICE_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [notice])

  function copyToClipboard(value: string, emptyMessage: string, doneMessage: string) {
    clearSelection()

    if (!value) {
      setNotice(emptyMessage)
      return
    }

    navigator.clipboard
      .writeText(value)
      .then(() => setNotice(doneMessage))
      .catch(() => setNotice("Couldn't copy that — try again."))
  }

  function handleCopyContent() {
    copyToClipboard(selectionText, "Couldn't find anything to copy.", 'Copied — ready to paste.')
  }

  function handleFindElement() {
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
