import { Check, X } from 'lucide-react'
import type { MouseEvent } from 'react'

type AutocorrectSuggestionProps = {
  correctedText: string
  rect: { left: number; top: number; width: number; height: number }
  onAccept: () => void
  onDismiss: () => void
}

function preventFocusSteal(event: MouseEvent) {
  event.preventDefault()
}

export function AutocorrectSuggestion({
  correctedText,
  rect,
  onAccept,
  onDismiss,
}: AutocorrectSuggestionProps) {
  return (
    <div className="bui-autocorrect" style={{ left: rect.left, top: rect.top + 6 }}>
      <div className="bui-autocorrect-text">{correctedText}</div>
      <div className="bui-autocorrect-actions">
        <button
          type="button"
          aria-label="Accept correction"
          className="bui-autocorrect-btn bui-autocorrect-btn--accept"
          onMouseDown={preventFocusSteal}
          onClick={onAccept}
        >
          <Check size={14} />
        </button>
        <button
          type="button"
          aria-label="Dismiss correction"
          className="bui-autocorrect-btn bui-autocorrect-btn--dismiss"
          onMouseDown={preventFocusSteal}
          onClick={onDismiss}
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
