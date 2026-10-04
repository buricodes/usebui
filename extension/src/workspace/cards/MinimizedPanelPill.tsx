type MinimizedPanelPillProps = {
  count?: number
  onRestore: () => void
}

export function MinimizedPanelPill({ count = 0, onRestore }: MinimizedPanelPillProps) {
  return (
    <button
      type="button"
      onClick={onRestore}
      className="bui-carry"
      aria-label={count > 0 ? `Buddy is holding ${count} result${count === 1 ? '' : 's'} — open` : 'Restore Buddy'}
      title="Click to bring it back"
    >
      <span className="bui-carry-sheet-back" />
      <span className="bui-carry-sheet-front" />
      <span className="bui-carry-rule bui-carry-rule-1" />
      <span className="bui-carry-rule bui-carry-rule-2" />
      {count > 0 && <span className="bui-carry-badge">{count}</span>}
    </button>
  )
}
